#!/usr/bin/env python3
"""Servidor multijugador por Wi-Fi local del Explorador 3D · OBT 12.000.

Uso:  python servidor-multijugador.py  [puerto]   (por defecto 8000)

Sirve el juego por HTTP y retransmite la partida por WebSocket. Solo usa la
biblioteca estándar de Python. Los demás jugadores, conectados a la misma red
Wi-Fi, abren la dirección que se muestra al arrancar (http://IP:8000).
La primera vez Windows puede pedir permiso de red para Python: aceptá en
redes privadas.
"""
import asyncio
import base64
import hashlib
import json
import random
import socket
import struct
import sys
from pathlib import Path

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
HERE = Path(__file__).resolve().parent
GAME = HERE / 'OBT 12000 - Recorrido 3D.html'
GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
SCORE_PER_KILL = 100
SCORE_LIMIT = 3000
ROUND_SECONDS = 240   # rondas de 4 minutos, como en Krunker
MAX_PLAYERS = 16
SNAP_HZ = 15          # instantáneas por segundo con el estado de todos
latest = {}           # id -> dict(s, sh, fresh)
COLORS = ['#e4572e', '#2e86ab', '#76b041', '#f3a712', '#9b5de5', '#00bbf9', '#f15bb5', '#fee440']

players = {}          # id -> dict(writer, name, score, kills, deaths, color, loadout)
next_id = 1
match = {'running': True, 'ends': 0.0}


def local_addresses():
    found = set()
    try:
        probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        probe.connect(('192.168.0.1', 9))
        found.add(probe.getsockname()[0])
        probe.close()
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            found.add(info[4][0])
    except OSError:
        pass
    return sorted(a for a in found if not a.startswith('127.')) or ['127.0.0.1']


async def send_frame(writer, text):
    data = text.encode('utf-8')
    header = bytes([0x81])
    if len(data) < 126:
        header += bytes([len(data)])
    elif len(data) < 65536:
        header += bytes([126]) + struct.pack('!H', len(data))
    else:
        header += bytes([127]) + struct.pack('!Q', len(data))
    writer.write(header + data)
    try:
        await writer.drain()
    except (ConnectionError, OSError):
        pass


async def read_frame(reader):
    head = await reader.readexactly(2)
    opcode = head[0] & 0x0F
    masked = head[1] & 0x80
    length = head[1] & 0x7F
    if length == 126:
        length = struct.unpack('!H', await reader.readexactly(2))[0]
    elif length == 127:
        length = struct.unpack('!Q', await reader.readexactly(8))[0]
    if length > 1_000_000:
        raise ConnectionError('mensaje demasiado grande')
    mask = await reader.readexactly(4) if masked else b'\0\0\0\0'
    payload = bytearray(await reader.readexactly(length))
    for i in range(length):
        payload[i] ^= mask[i % 4]
    return opcode, bytes(payload)


async def broadcast(message, skip=None):
    text = json.dumps(message, separators=(',', ':'))
    for pid, player in list(players.items()):
        if pid != skip:
            await send_frame(player['writer'], text)


def scoreboard():
    return [{'id': pid, 'name': p['name'], 'score': p['score'], 'kills': p['kills'], 'deaths': p['deaths'], 'color': p['color']}
            for pid, p in players.items()]


def time_left():
    return max(0.0, match['ends'] - asyncio.get_event_loop().time())


async def restart_later():
    await asyncio.sleep(10)
    for p in players.values():
        p['score'] = p['kills'] = p['deaths'] = 0
    match['running'] = True
    match['ends'] = asyncio.get_event_loop().time() + ROUND_SECONDS
    await broadcast({'t': 'restart', 'scores': scoreboard(), 'time': time_left()})


async def end_round():
    if not match['running']:
        return
    match['running'] = False
    best = max(players.values(), key=lambda p: p['score'], default=None)
    await broadcast({'t': 'end', 'winner': None, 'name': best['name'] if best else '—', 'scores': scoreboard()})
    asyncio.ensure_future(restart_later())


async def snapshots():
    while True:
        await asyncio.sleep(1 / SNAP_HZ)
        fresh = [(pid, e) for pid, e in latest.items() if e['fresh'] and e['s'] is not None and pid in players]
        if not fresh:
            continue
        rows = []
        for pid, e in fresh:
            rows.append([pid, e['s'], e['sh']] if e['sh'] else [pid, e['s']])
            e['sh'] = []
            e['fresh'] = False
        for pid, player in list(players.items()):
            others = [r for r in rows if r[0] != pid]
            if others:
                await send_frame(player['writer'], json.dumps({'t': 'snap', 'e': others}, separators=(',', ':')))


async def round_clock():
    while True:
        await asyncio.sleep(1)
        if match['running'] and players and time_left() <= 0:
            await end_round()
        if not players:
            match['ends'] = asyncio.get_event_loop().time() + ROUND_SECONDS


async def websocket_session(reader, writer):
    global next_id
    pid = next_id
    next_id += 1
    player = {'writer': writer, 'name': 'Marino ' + str(pid), 'score': 0, 'kills': 0, 'deaths': 0,
              'color': COLORS[(pid - 1) % len(COLORS)], 'loadout': []}
    try:
        while True:
            opcode, payload = await read_frame(reader)
            if opcode == 0x8:
                break
            if opcode == 0x9:
                writer.write(bytes([0x8A, len(payload)]) + payload)
                continue
            if opcode != 0x1:
                continue
            try:
                msg = json.loads(payload.decode('utf-8'))
            except ValueError:
                continue
            kind = msg.get('t')
            if kind == 'join' and pid not in players and len(players) >= MAX_PLAYERS:
                await send_frame(writer, json.dumps({'t': 'full', 'max': MAX_PLAYERS}))
                break
            if kind == 'join' and pid not in players:
                player['name'] = str(msg.get('name') or player['name'])[:20]
                player['loadout'] = [str(w) for w in msg.get('loadout', [])][:2]
                players[pid] = player
                await send_frame(writer, json.dumps({'t': 'welcome', 'id': pid, 'color': player['color'], 'time': time_left(),
                                                     'limit': SCORE_LIMIT, 'perKill': SCORE_PER_KILL, 'scores': scoreboard()}))
                await broadcast({'t': 'join', 'id': pid, 'name': player['name'], 'color': player['color'], 'scores': scoreboard()}, skip=pid)
                print(f'  + {player["name"]} se unió ({len(players)} en la partida)')
            elif pid not in players:
                continue
            elif kind == 'st':
                entry = latest.setdefault(pid, {'s': None, 'sh': [], 'fresh': False})
                entry['s'] = msg.get('s')
                entry['fresh'] = True
                entry['sh'].extend((msg.get('sh') or [])[:4])
            elif kind == 'hit':
                target = players.get(msg.get('target'))
                if target:
                    await send_frame(target['writer'], json.dumps({'t': 'hit', 'from': pid, 'dmg': msg.get('dmg', 0), 'w': msg.get('w'),
                                                                   'sv': msg.get('sv'), 'hs': msg.get('hs')}))
            elif kind in ('proj', 'chat'):
                msg['id'] = pid
                if kind == 'chat':
                    msg['text'] = str(msg.get('text', ''))[:140]
                await broadcast(msg, skip=pid)
            elif kind == 'died':
                player['deaths'] += 1
                killer = players.get(msg.get('by'))
                if killer and msg.get('by') != pid and match['running']:
                    killer['score'] += SCORE_PER_KILL
                    killer['kills'] += 1
                await broadcast({'t': 'kill', 'killer': msg.get('by'), 'victim': pid, 'w': msg.get('w'), 'scores': scoreboard()})
                if killer and killer['score'] >= SCORE_LIMIT and match['running']:
                    await end_round()
    except (asyncio.IncompleteReadError, ConnectionError, OSError):
        pass
    finally:
        latest.pop(pid, None)
        if players.pop(pid, None):
            print(f'  - {player["name"]} salió ({len(players)} en la partida)')
            await broadcast({'t': 'leave', 'id': pid, 'scores': scoreboard()})
        writer.close()


async def handle(reader, writer):
    try:
        request = await asyncio.wait_for(reader.readuntil(b'\r\n\r\n'), 10)
    except (asyncio.IncompleteReadError, asyncio.LimitOverrunError, asyncio.TimeoutError, ConnectionError):
        writer.close()
        return
    lines = request.decode('latin-1').split('\r\n')
    try:
        method, path, _ = lines[0].split(' ', 2)
    except ValueError:
        writer.close()
        return
    headers = {}
    for line in lines[1:]:
        if ':' in line:
            key, value = line.split(':', 1)
            headers[key.strip().lower()] = value.strip()
    if path.startswith('/ws') and headers.get('upgrade', '').lower() == 'websocket':
        key = headers.get('sec-websocket-key', '')
        accept = base64.b64encode(hashlib.sha1((key + GUID).encode()).digest()).decode()
        writer.write(('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
                      f'Sec-WebSocket-Accept: {accept}\r\n\r\n').encode())
        await writer.drain()
        await websocket_session(reader, writer)
        return
    if method == 'GET' and path.split('?')[0] in ('/', '/index.html', '/juego'):
        body = GAME.read_bytes()
        writer.write(('HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\n'
                      f'Content-Length: {len(body)}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n').encode() + body)
    elif path.split('?')[0] == '/favicon.ico':
        writer.write(b'HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n')
    else:
        body = 'No encontrado'.encode()
        writer.write(('HTTP/1.1 404 Not Found\r\nContent-Type: text/plain; charset=utf-8\r\n'
                      f'Content-Length: {len(body)}\r\nConnection: close\r\n\r\n').encode() + body)
    try:
        await writer.drain()
    finally:
        writer.close()


async def main():
    if not GAME.exists():
        print('No encuentro el juego:', GAME)
        return
    server = await asyncio.start_server(handle, '0.0.0.0', PORT, limit=2 ** 20)
    match['ends'] = asyncio.get_event_loop().time() + ROUND_SECONDS
    asyncio.ensure_future(round_clock())
    asyncio.ensure_future(snapshots())
    print('Explorador 3D · servidor multijugador')
    print('Compartí este link con los jugadores de tu misma red Wi-Fi:')
    for address in local_addresses():
        print(f'   http://{address}:{PORT}')
    print('En esta PC también podés usar  http://localhost:' + str(PORT))
    print('Ctrl+C para cerrar.\n')
    async with server:
        await server.serve_forever()


if __name__ == '__main__':
    random.seed()
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print('\nServidor cerrado.')
