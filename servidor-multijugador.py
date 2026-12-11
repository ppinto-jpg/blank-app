#!/usr/bin/env python3
"""Servidor multijugador por Wi-Fi local del Explorador 3D · OBT 12.000.

Uso:  python servidor-multijugador.py  [puerto]  [modo]
      puerto: 8000 por defecto
      modo: todos (por defecto), equipos, bandera, rey o hundilo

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
MODE_ALIASES = {'todos': 'ffa', 'equipos': 'tdm', 'bandera': 'ctf', 'rey': 'koth', 'hundilo': 'sink',
                'ffa': 'ffa', 'tdm': 'tdm', 'ctf': 'ctf', 'koth': 'koth', 'sink': 'sink'}
MODE = MODE_ALIASES.get((sys.argv[2] if len(sys.argv) > 2 else 'todos').lower(), 'ffa')
MODE_TEAMS = MODE in ('tdm', 'ctf', 'sink')
GOALS = {'ffa': 3000, 'tdm': 40, 'ctf': 3, 'koth': 600, 'sink': 0}
MODE_NAMES = {'ffa': 'Todos contra todos', 'tdm': 'Equipos Puente contra Proa', 'ctf': 'Capturar la bandera', 'koth': 'Rey del puente', 'sink': 'Hundilo'}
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
teams = {'puente': 0, 'proa': 0}
votes = {}            # id -> {'m': modo, 'w': clima} durante la pausa entre rondas
flag = {'carrier': None, 'pos': None, 'dropT': 0}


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
    return [{'id': pid, 'name': p['name'], 'score': p['score'], 'kills': p['kills'], 'deaths': p['deaths'], 'color': p['color'],
             'team': p.get('team'), 'cos': p.get('cos')} for pid, p in players.items()]


def info():
    return {'game': MODE, 'teams': dict(teams), 'flag': dict(flag), 'goal': GOALS[MODE]}


def team_name(team):
    return 'Equipo Puente' if team == 'puente' else 'Equipo Proa'


async def drop_flag(pos):
    flag.update(carrier=None, pos=pos, dropT=20 if pos else 0)
    await broadcast({'t': 'flag', **info()})


def time_left():
    return max(0.0, match['ends'] - asyncio.get_event_loop().time())


def tally():
    modes, weather = {}, {}
    for v in votes.values():
        if v.get('m'):
            modes[v['m']] = modes.get(v['m'], 0) + 1
        if v.get('w'):
            weather[v['w']] = weather.get(v['w'], 0) + 1
    return {'modes': modes, 'weather': weather}


async def restart_later():
    global MODE, MODE_TEAMS
    await asyncio.sleep(10)
    for p in players.values():
        p['score'] = p['kills'] = p['deaths'] = 0
    result = tally()
    next_mode = max(result['modes'].items(), key=lambda kv: kv[1])[0] if result['modes'] else None
    next_weather = max(result['weather'].items(), key=lambda kv: kv[1])[0] if result['weather'] else None
    votes.clear()
    if next_mode and next_mode != MODE:
        MODE = next_mode
        MODE_TEAMS = MODE in ('tdm', 'ctf', 'sink')
        for i, p in enumerate(players.values()):
            p['team'] = ('puente' if i % 2 == 0 else 'proa') if MODE_TEAMS else None
        print('  Modo votado para la próxima ronda:', MODE_NAMES[MODE])
    teams.update(puente=0, proa=0)
    flag.update(carrier=None, pos=None, dropT=0)
    match['running'] = True
    match['ends'] = asyncio.get_event_loop().time() + ROUND_SECONDS
    await broadcast({'t': 'restart', 'scores': scoreboard(), 'time': time_left(),
                     'weather': next_weather or random.choice(['clear', 'clear', 'fog', 'storm', 'night']), **info()})


async def end_round(winner=None):
    if not match['running']:
        return
    match['running'] = False
    if winner is None:
        if MODE == 'sink':
            winner = 'Puente: ¡el buque aguantó!'
        elif MODE_TEAMS:
            winner = 'Empate' if teams['puente'] == teams['proa'] else team_name('puente' if teams['puente'] > teams['proa'] else 'proa')
        else:
            best = max(players.values(), key=lambda p: p['score'], default=None)
            winner = best['name'] if best else '—'
    await broadcast({'t': 'end', 'winner': None, 'name': winner, 'scores': scoreboard(), **info()})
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
        if match['running'] and MODE == 'koth':
            kings = [pid for pid, e in latest.items() if pid in players and e['s'] and len(e['s']) > 7 and (e['s'][7] & 1) and (e['s'][7] & 256)]
            if len(kings) == 1:
                king = players[kings[0]]
                king['score'] += 10
                await broadcast({'t': 'king', 'id': kings[0], 'scores': scoreboard()})
                if king['score'] >= GOALS['koth']:
                    await end_round(king['name'])
            else:
                await broadcast({'t': 'king', 'id': -1 if kings else None})
        if flag['dropT'] > 0:
            flag['dropT'] -= 1
            if flag['dropT'] == 0:
                flag['pos'] = None
                await broadcast({'t': 'flag', **info(), 'back': True})
        if not players:
            match['ends'] = asyncio.get_event_loop().time() + ROUND_SECONDS


async def websocket_session(reader, writer):
    global next_id
    pid = next_id
    next_id += 1
    player = {'writer': writer, 'name': 'Marino ' + str(pid), 'score': 0, 'kills': 0, 'deaths': 0,
              'color': COLORS[(pid - 1) % len(COLORS)], 'team': None, 'cos': None}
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
                cos = msg.get('cos') if isinstance(msg.get('cos'), dict) else None
                player['cos'] = {k: str(cos.get(k, ''))[:12] for k in ('h', 's', 'c')} if cos else None
                if MODE_TEAMS:
                    count = lambda t: sum(1 for p in players.values() if p.get('team') == t)
                    player['team'] = 'puente' if count('puente') <= count('proa') else 'proa'
                players[pid] = player
                await send_frame(writer, json.dumps({'t': 'welcome', 'id': pid, 'color': player['color'], 'time': time_left(), 'team': player['team'],
                                                     'limit': SCORE_LIMIT, 'perKill': SCORE_PER_KILL, 'scores': scoreboard(), **info()}))
                await broadcast({'t': 'join', 'id': pid, 'name': player['name'], 'color': player['color'], 'team': player['team'],
                                 'cos': player['cos'], 'scores': scoreboard()}, skip=pid)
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
            elif kind in ('proj', 'chat', 'fx'):
                msg['id'] = pid
                if kind == 'chat':
                    msg['text'] = str(msg.get('text', ''))[:140]
                await broadcast(msg, skip=pid)
            elif kind == 'died':
                player['deaths'] += 1
                killer = players.get(msg.get('by'))
                friendly = killer and killer.get('team') and killer.get('team') == player.get('team')
                if killer and msg.get('by') != pid and match['running'] and not friendly:
                    killer['score'] += SCORE_PER_KILL
                    killer['kills'] += 1
                    if MODE == 'tdm' and killer.get('team'):
                        teams[killer['team']] += 1
                if flag['carrier'] == pid:
                    await drop_flag(msg.get('pos'))
                await broadcast({'t': 'kill', 'killer': msg.get('by'), 'victim': pid, 'w': msg.get('w'), 'scores': scoreboard(), **info()})
                if MODE == 'ffa' and killer and killer['score'] >= SCORE_LIMIT and match['running']:
                    await end_round(killer['name'])
                if MODE == 'tdm' and killer and killer.get('team') and teams[killer['team']] >= GOALS['tdm']:
                    await end_round(team_name(killer['team']))
            elif kind == 'flag' and MODE == 'ctf' and match['running']:
                action = msg.get('a')
                if action == 'take' and flag['carrier'] is None:
                    flag.update(carrier=pid, pos=None, dropT=0)
                    await broadcast({'t': 'flag', **info(), 'by': pid})
                elif action == 'drop' and flag['carrier'] == pid:
                    await drop_flag(msg.get('pos'))
                elif action == 'cap' and flag['carrier'] == pid and player.get('team'):
                    teams[player['team']] += 1
                    player['score'] += 300
                    flag.update(carrier=None, pos=None, dropT=0)
                    await broadcast({'t': 'flag', **info(), 'cap': pid, 'scores': scoreboard()})
                    if teams[player['team']] >= GOALS['ctf']:
                        await end_round(team_name(player['team']))
            elif kind == 'vote' and not match['running']:
                votes[pid] = {'m': msg.get('m') if msg.get('m') in GOALS else None,
                              'w': msg.get('w') if msg.get('w') in ('clear', 'fog', 'storm', 'night') else None}
                await broadcast({'t': 'votes', 'tally': tally()})
            elif kind == 'sunk' and MODE == 'sink':
                await end_round('Proa: ¡hundieron el buque!')
    except (asyncio.IncompleteReadError, ConnectionError, OSError):
        pass
    finally:
        latest.pop(pid, None)
        if flag['carrier'] == pid:
            flag.update(carrier=None, pos=None, dropT=0)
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
    print('Explorador 3D · servidor multijugador · modo:', MODE_NAMES[MODE])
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
