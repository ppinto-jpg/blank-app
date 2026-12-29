// Página del ícono de inicio: abierta desde el ícono, salta a Bluefy. En Safari muestra cómo agregarlo.
const go = document.querySelector('#go'), home = new URL('./', location.href).href;
// Con «#volver», si Pista ya está abierta el navegador no recarga la página y el Bluetooth sigue conectado.
go.href = `bluefy://open?url=${home}%23volver`;
if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) {
  document.querySelector('#how').hidden = true;
  const jump = () => { location.href = go.href; };
  addEventListener('load', () => setTimeout(jump, 150)); document.addEventListener('visibilitychange', () => { if (!document.hidden) jump(); });
}
