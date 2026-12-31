// El móvil de la mesa: lee la carta, espera a estar boca abajo, pone la música, la corta y dice si la respuesta es buena.
// Hasta que acaba la carta, el título bueno solo sale mezclado: entre los tres de la ayuda o entre los que se parecen a lo escrito.
(function () {
  'use strict';

  const { SEGUNDOS, leerCodigo, leerNumero, elegirOpciones, crearGiro, crearAvance, buscarTitulos, esAcierto } = Logica;
  const NEUTRO = 'M7lc1UVf-VE'; // vídeo de muestra de YouTube, no es una canción del juego
  const SIN_ARRANCAR_MS = 5000, SIN_YOUTUBE_MS = 15000, RARO_MS = 1500, RECOLOCAR_MS = 300, IDAS = 3, CUENTA_S = 5, LADO_FOTO = 480, DOBLE_TOQUE_MS = 400;
  const $ = (id) => document.getElementById(id);
  const SECCIONES = ['inicio', 'buscar', 'carta', 'responder', 'confirmar', 'resultado', 'fallo', 'recargar', 'cancelar'];

  let paso = 'inicio';
  let ronda = null; // { numero, cancion, segundos, oida }: dura mientras no se cambie de carta
  const ayudas = {}; // número: sus tres títulos. Otros distintos delatarían el bueno, aunque se abra otra carta en medio
  let player = null, listo = false, preparandoSonido = 0, plazo = 0, ordenado = 0, avisado = false, raroDesde = 0, vigia = 0, cuentas = 0;
  let audio = null, luz = null, camara = null, turnoCamara = 0;
  const giro = crearGiro();

  let desdeCuando = 0, protegido = false;
  function mostrar(nuevo, texto, ...secciones) {
    protegido = nuevo === 'confirmar' || nuevo === 'resultado' || (nuevo === 'carta' && paso === 'resultado');
    paso = nuevo;
    desdeCuando = performance.now();
    if (texto) $('aviso').textContent = texto;
    for (const s of SECCIONES) $(s).hidden = !secciones.includes(s);
    $('marco').classList.toggle('fuera', !['prepararSonido', 'arrancando', 'sonando'].includes(paso));
  }

  // Un doble toque no puede confirmar una respuesta, saltarse el resultado ni elegir segundos.
  document.addEventListener('click', (e) => {
    if (protegido && performance.now() - desdeCuando < DOBLE_TOQUE_MS) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  // ---- Giro
  function alGirar(suceso) {
    if (suceso === 'abajo' && paso === 'esperandoGiro') arrancar();
    else if (suceso === 'arriba' && paso === 'sonando') terminar('Se ha parado porque le has dado la vuelta.');
    else if (suceso === 'arriba' && paso === 'arrancando') noArranca();
  }
  addEventListener('deviceorientation', (e) => alGirar(giro.medir(e.beta, e.gamma, performance.now())));
  setInterval(() => { alGirar(giro.latido(performance.now())); mirarCarga(); vigilarSuelta(); }, 100);

  async function dejarPantallaEncendida() {
    if (!navigator.wakeLock || luz) return;
    try {
      luz = await navigator.wakeLock.request('screen');
      luz.addEventListener('release', () => { luz = null; });
    } catch { /* sin batería o sin permiso: se apaga como siempre */ }
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { if (paso !== 'inicio') dejarPantallaEncendida(); if (paso === 'cargandoSonido') prepararSonido(); return; }
    cerrarCamara();
    clearTimeout(plazo); // fuera de la página no cuenta: al volver empieza otra vez
    if (paso === 'buscar') verBuscar();
    if (['esperandoGiro', 'cuenta', 'arrancando', 'sonando'].includes(paso)) terminar('Se ha parado porque has salido de la página.');
  });

  function pitar(veces) {
    if (!audio || audio.state !== 'running') return;
    for (let i = 0; i < veces; i++) {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.3;
      o.frequency.value = veces > 1 ? 300 : 880;
      g.gain.value = 0.15;
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + 0.18);
    }
  }

  // ---- Sonido. El iPhone solo deja sonar solo a un reproductor que se haya tocado una vez: por eso hay uno para toda la partida
  // y se toca con un vídeo que no es del juego.
  window.onYouTubeIframeAPIReady = () => {
    player = new YT.Player('hueco', {
      width: '100%', height: '100%', videoId: NEUTRO, playerVars: { playsinline: 1, rel: 0, controls: 1, fs: 0 },
      events: {
        onReady: () => { listo = true; taparNombre(); if (paso === 'cargandoSonido' || paso === 'sinYoutube') prepararSonido(); },
        onStateChange: ({ data }) => alCambiar(data),
        onError: () => {
          if (paso === 'arrancando' || paso === 'sonando') { pitar(2); noArranca('Este vídeo no se puede poner. Prueba otra vez o usa otra carta.'); }
          else if ((paso === 'prepararSonido' || paso === 'cargandoSonido') && esNeutro()) sinYoutube(); // puede llegar tarde el error de la canción anterior
        },
      },
    });
  };
  {
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = sinYoutube;
    document.head.append(s);
  }

  // YouTube pone el título de la canción como nombre del marco, y lo leería un lector de pantalla.
  function taparNombre() {
    const marco = player.getIframe(), NOMBRE = 'Reproductor de YouTube';
    const tapar = () => { if (marco.title !== NOMBRE) marco.title = NOMBRE; };
    new MutationObserver(tapar).observe(marco, { attributes: true, attributeFilter: ['title'] });
    tapar();
  }

  $('activar').onclick = async () => {
    $('activar').disabled = true;
    try { audio = new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { /* sin pitidos */ }
    try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch { /* se jugará con la cuenta atrás */ }
    dejarPantallaEncendida();
    prepararSonido();
  };
  function sinYoutube() {
    clearTimeout(plazo);
    mostrar('sinYoutube', 'No se puede cargar YouTube. Mira si hay internet y recarga la página.', 'recargar', ...(ronda ? ['fallo'] : []));
  }
  $('recarga').onclick = () => location.reload();
  const esNeutro = () => (player.getVideoUrl() || '').includes(NEUTRO);
  // El vídeo no se enseña hasta que es el neutro: antes tendría la última canción, con su título.
  function prepararSonido() {
    clearTimeout(preparandoSonido);
    clearTimeout(plazo);
    preparandoSonido = 0;
    if (listo && esNeutro()) {
      mostrar('prepararSonido', 'Toca el vídeo y espera a que suene. No es una canción del juego.');
      return;
    }
    mostrar('cargandoSonido', 'Cargando YouTube…');
    plazo = setTimeout(sinYoutube, SIN_YOUTUBE_MS);
    if (listo) player.cueVideoById(NEUTRO);
  }
  function mirarCarga() {
    if ((paso === 'cargandoSonido' || paso === 'sinYoutube') && listo && !document.hidden && player.getPlayerState() === YT.PlayerState.CUED && esNeutro()) prepararSonido();
  }
  function alCambiar(estado) {
    if (estado === YT.PlayerState.PLAYING) {
      if (paso === 'prepararSonido') {
        preparandoSonido = preparandoSonido || setTimeout(() => {
          player.pauseVideo();
          if (ronda) verCarta('Sonido listo.');
          else verBuscar('Sonido listo. Escanea la primera carta.');
        }, 1500);
      } else if (paso !== 'arrancando' && paso !== 'sonando') player.pauseVideo();
    } else if (paso === 'sonando' && estado === YT.PlayerState.ENDED) terminar('Se ha acabado la canción.');
    else if (paso === 'sonando' && estado === YT.PlayerState.PAUSED) terminar('Se ha parado la música.');
  }

  // ---- Buscar la carta
  function verBuscar(texto) {
    $('camara').hidden = true;
    $('escanear').hidden = false;
    mostrar('buscar', texto || 'Escanea la carta sin darle la vuelta.', 'buscar');
  }
  function cerrarCamara() {
    turnoCamara++;
    if (camara) camara.getTracks().forEach((t) => t.stop());
    camara = null;
    $('camara').srcObject = null;
  }
  async function abrirCamara() {
    cerrarCamara();
    const mio = turnoCamara;
    $('escanear').hidden = true;
    try {
      const flujo = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } } });
      if (mio !== turnoCamara) { flujo.getTracks().forEach((t) => t.stop()); return; }
      camara = flujo;
      flujo.getVideoTracks()[0].onended = () => { if (mio === turnoCamara) { cerrarCamara(); verBuscar('La cámara se ha parado. Vuelve a escanear.'); } };
      const v = $('camara');
      v.srcObject = flujo;
      v.hidden = false;
      await v.play();
      $('aviso').textContent = 'Apunta al dibujo de la carta.';
      leer(mio);
    } catch {
      if (mio !== turnoCamara) return;
      cerrarCamara();
      verBuscar('No se puede usar la cámara. Escribe el número de la carta.');
    }
  }
  const lienzo = document.createElement('canvas'), pincel = lienzo.getContext('2d', { willReadFrequently: true });
  lienzo.width = lienzo.height = LADO_FOTO;
  function leer(mio) {
    if (mio !== turnoCamara || paso !== 'buscar') return;
    const v = $('camara'), lado = Math.min(v.videoWidth, v.videoHeight);
    if (lado) {
      pincel.drawImage(v, (v.videoWidth - lado) / 2, (v.videoHeight - lado) / 2, lado, lado, 0, 0, LADO_FOTO, LADO_FOTO);
      const qr = jsQR(pincel.getImageData(0, 0, LADO_FOTO, LADO_FOTO).data, LADO_FOTO, LADO_FOTO, { inversionAttempts: 'dontInvert' });
      const numero = qr && leerCodigo(qr.data);
      if (numero && abrirCarta(numero)) return;
      if (qr && qr.data && !numero) $('aviso').textContent = 'Ese dibujo no es de una carta del juego.';
    }
    setTimeout(leer, 120, mio);
  }
  $('escanear').onclick = abrirCamara;
  $('porNumero').onsubmit = (e) => {
    e.preventDefault();
    const numero = leerNumero($('numero').value);
    if (!numero) $('aviso').textContent = 'Escribe el número que pone en la carta.';
    else abrirCarta(numero);
  };

  // ---- La carta
  function abrirCarta(numero) {
    const cancion = Object.hasOwn(CANCIONES, numero) && CANCIONES[numero];
    if (!cancion) { $('aviso').textContent = `La carta ${numero} no está en la lista. Usa otra.`; return false; }
    cerrarCamara();
    $('numero').value = ''; // aquí y no al buscar: si la cámara falla, no se pierde lo que se está escribiendo
    document.activeElement.blur(); // que se esconda el teclado
    if (!ronda || ronda.numero !== numero) ronda = { numero, cancion, segundos: 0, oida: false };
    $('cual').textContent = numero;
    $('tipo').textContent = cancion.tipo;
    verCarta('Elige los segundos de la puja.');
    return true;
  }
  function verCarta(texto) {
    [...$('segundos').children].forEach((b) => b.setAttribute('aria-pressed', Number(b.value) === ronda.segundos));
    $('escuchar').disabled = !ronda.segundos;
    $('opciones').hidden = true;
    $('comprobar').hidden = $('nadie').hidden = !ronda.oida;
    $('ayuda').textContent = 'Ayuda: ver tres títulos';
    mostrar('carta', texto, 'carta');
  }
  for (const s of SEGUNDOS) {
    const b = document.createElement('button');
    b.value = b.textContent = s;
    b.setAttribute('aria-pressed', false);
    b.onclick = () => { ronda.segundos = s; $('escuchar').disabled = false; [...$('segundos').children].forEach((x) => x.setAttribute('aria-pressed', x === b)); };
    $('segundos').append(b);
  }
  $('ayuda').onclick = () => {
    if (!$('opciones').hidden) { verCarta('Elige los segundos de la puja.'); return; }
    const tres = ayudas[ronda.numero] = ayudas[ronda.numero] || elegirOpciones(ronda.numero, CANCIONES);
    ponerTitulos($('opciones'), tres, !ronda.oida);
    $('opciones').hidden = false;
    $('ayuda').textContent = 'Esconder los títulos';
    $('aviso').textContent = tres.length ? `Uno de estos tres es el bueno.${ronda.oida ? ' Toca uno para responder.' : ''}` : 'No hay bastantes canciones para dar ayuda.';
  };
  const otraCarta = () => { verBuscar(); abrirCamara(); };
  $('siguiente').onclick = otraCarta;

  // ---- Responder. No se dice nada de la carta hasta que se confirma, y con «No» no se dice cuál era.
  function ponerTitulos(lista, titulos, quietos) {
    lista.replaceChildren(...titulos.map((t) => {
      const li = document.createElement('li'), b = document.createElement('button');
      b.textContent = t;
      b.disabled = Boolean(quietos);
      b.onclick = () => confirmarRespuesta(t);
      li.append(b);
      return li;
    }));
  }
  function verResponder() {
    $('respuesta').value = '';
    buscarRespuesta();
    mostrar('responder', 'Escribe tu respuesta y tócala en la lista.', 'responder');
    $('respuesta').focus();
  }
  function buscarRespuesta() {
    const titulos = buscarTitulos($('respuesta').value, CANCIONES);
    $('busqueda').textContent = !titulos ? 'Escribe al menos 3 letras.' : titulos.length ? '' : 'Nada parecido. Prueba con otra palabra o mira todos los títulos.';
    ponerTitulos($('parecidos'), titulos || []);
    ponerTitulos($('enteros'), []);
  }
  $('respuesta').oninput = buscarRespuesta;
  $('respuesta').onkeydown = (e) => { if (e.key === 'Enter') $('respuesta').blur(); }; // esconde el teclado para ver la lista
  $('todas').onclick = () => { $('respuesta').blur(); $('busqueda').textContent = 'Abajo están todos los títulos, por orden alfabético.'; ponerTitulos($('parecidos'), []); ponerTitulos($('enteros'), buscarTitulos('', CANCIONES, true)); };
  $('comprobar').onclick = verResponder;
  $('dejarRespuesta').onclick = () => verCarta('Elige los segundos.');

  function confirmar(pregunta, boton, alConfirmar) {
    document.activeElement.blur();
    const volver = paso === 'responder' ? () => mostrar('responder', 'Escribe tu respuesta y tócala en la lista.', 'responder') : () => verCarta('Elige los segundos.');
    $('pregunta').textContent = pregunta;
    $('confirmo').textContent = boton;
    $('confirmo').onclick = alConfirmar;
    $('desisto').onclick = volver;
    mostrar('confirmar', 'Confírmalo.', 'confirmar');
  }
  const confirmarRespuesta = (titulo) => confirmar(`¿Respondes «${titulo}»?`, 'Sí, es mi respuesta', () => comprobar(titulo));
  $('noEsta').onclick = () => confirmar('¿Tu respuesta no está en la lista? Cuenta como fallo.', 'Sí, cuenta como fallo', () => comprobar(null));
  $('nadie').onclick = () => confirmar('¿Nadie la sabe? Se verá el título y se acaba la carta.', 'Sí, ver el título', () => acabarCarta('Nadie la sabía', false));

  function comprobar(titulo) {
    if (esAcierto(titulo, ronda.cancion)) { acabarCarta('Respuesta acertada', true); return; }
    ronda.segundos = 0; // el siguiente en contestar oye otros
    verVeredicto('No', false);
    $('solucion').hidden = true;
    $('seguir').textContent = 'Seguir con la carta';
    $('seguir').onclick = () => verCarta('Elige los segundos para seguir.');
    mostrar('resultado', 'No es esa', 'resultado');
  }
  function verVeredicto(texto, si) {
    $('veredicto').hidden = !texto;
    $('veredicto').textContent = texto;
    $('veredicto').classList.toggle('si', si);
  }
  function acabarCarta(texto, acertada) {
    const { titulo, compositor, anio } = ronda.cancion, [nombre, datos] = $('solucion').children;
    delete ayudas[ronda.numero];
    ronda = null;
    verVeredicto(acertada ? 'Sí' : '', acertada);
    nombre.textContent = titulo;
    datos.textContent = [compositor, anio].filter(Boolean).join(', ');
    $('solucion').hidden = false;
    $('seguir').textContent = 'Siguiente carta';
    $('seguir').onclick = () => { nombre.textContent = datos.textContent = ''; otraCarta(); };
    mostrar('resultado', texto, 'resultado');
  }

  // ---- Escuchar
  function escuchar() {
    if (audio) audio.resume(); // el iPhone lo deja en pausa tras una llamada o al cambiar de aplicación
    if (giro.hay) {
      mostrar('esperandoGiro', 'Pon el móvil boca abajo en la mesa.', 'cancelar');
      if (giro.abajo) arrancar();
      return;
    }
    // Sin sensor no se sabe cuándo está boca abajo: se da tiempo a ponerlo.
    const mia = ++cuentas;
    let n = CUENTA_S;
    mostrar('cuenta', null, 'cancelar');
    (function contar() {
      if (paso !== 'cuenta' || mia !== cuentas) return;
      if (!n) { arrancar(); return; }
      $('aviso').textContent = `Ponlo boca abajo: ${n--}. No lo levantes hasta que se corte.`;
      setTimeout(contar, 1000);
    })();
  }
  $('escuchar').onclick = escuchar;
  $('otraVez').onclick = escuchar;
  $('reactivar').onclick = prepararSonido;
  $('volver').onclick = () => verCarta('Elige los segundos de la puja.');
  $('parar').onclick = () => { if (paso === 'arrancando' && avisado) noArranca(); else terminar('Cancelado.'); };

  let avance = null, idas = 0;
  function arrancar() {
    mostrar('arrancando', 'Suena la música…', 'cancelar');
    ordenado = performance.now();
    avisado = false;
    raroDesde = 0;
    idas = 0;
    avance = crearAvance();
    player.loadVideoById({ videoId: ronda.cancion.youtube, startSeconds: ronda.cancion.inicio });
    clearInterval(vigia);
    vigia = setInterval(vigilar, 50);
  }
  function vigilar() {
    const van = (player.getCurrentTime() || 0) - ronda.cancion.inicio;
    // A veces YouTube suena y sigue diciendo que no ha empezado: si la posición avanza, suena. Sin esto no se cortaría.
    const avanza = avance.medir(van, performance.now()), estado = player.getPlayerState(), { PLAYING, PAUSED, ENDED, CUED } = YT.PlayerState;
    const suya = (estado === PLAYING || (avanza && ![PAUSED, ENDED, CUED].includes(estado))) && (player.getVideoUrl() || '').includes(ronda.cancion.youtube);
    if (paso === 'arrancando') {
      if (suya && van > 0.02 && van < 3) { paso = 'sonando'; ronda.oida = true; } // antes puede dar la posición de otra canción o salir un anuncio
      else if (!avisado && performance.now() - ordenado > SIN_ARRANCAR_MS) {
        avisado = true;
        pitar(2);
        $('aviso').textContent = `Aún no suena. Si es un anuncio, espera; si no, ${giro.hay ? 'dale la vuelta' : 'cancela'}.`;
      }
      // Suena por donde no toca, porque YouTube no ha hecho caso del comienzo: se lleva a su sitio, y se insiste porque también puede perder esa orden. Si ni así, mejor pararla que dejarla sin corte.
      // Al empezar puede dar un instante la posición anterior.
      if (paso === 'arrancando' && suya && (van >= 3 || van < -1) && van + ronda.cancion.inicio > 0.02) {
        raroDesde = raroDesde || performance.now();
        const lleva = performance.now() - raroDesde;
        if (idas < IDAS && lleva > (idas ? RARO_MS : RECOLOCAR_MS)) { idas++; raroDesde = performance.now(); player.seekTo(ronda.cancion.inicio, true); }
        else if (idas === IDAS && lleva > RARO_MS) { pitar(2); noArranca(); }
      } else raroDesde = 0;
    }
    if (paso === 'sonando' && van >= ronda.segundos) { terminar('¡Tiempo!'); pitar(1); }
  }
  // YouTube puede perder la orden de parar si aún está cargando, y sonar luego sin avisar: si avanza cuando no toca, se para otra vez.
  let suelta = crearAvance();
  function vigilarSuelta() {
    if (!listo || ['arrancando', 'sonando', 'prepararSonido'].includes(paso)) { suelta = crearAvance(); return; }
    if (suelta.medir(player.getCurrentTime() || 0, performance.now())) player.pauseVideo();
  }
  function parar() {
    clearInterval(vigia);
    if (listo) player.pauseVideo();
  }
  // Se esconde el vídeo antes de que nadie pueda ver el título.
  function terminar(texto) { parar(); verCarta(texto); }
  function noArranca(texto = 'La música no ha llegado a sonar.') { parar(); mostrar('fallo', texto, 'fallo'); }
})();
