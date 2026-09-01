import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// ⬇️ CREDENCIALS SUPABASE
const SUPABASE_URL = 'https://bqhzvyviagiwfvkyfxio.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJxaHp2eXZpYWdpd2Z2a3lmeGlvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc0MzI5NDgsImV4cCI6MjEwMzAwODk0OH0.jaV9-Adivkg7wZYDxPuR9NHzidEp1pW-Nj9dEshXaTc';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const el = (id) => document.getElementById(id);
const params = new URLSearchParams(window.location.search);
const numCarpeta = params.get('carpeta');

let usuariActual = null;
let rolActual = null;
let carpetaActual = null;

// ---------------------------------------------------------------
//  SESSIÓ / LOGIN
// ---------------------------------------------------------------
async function comprovarSessio() {
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    usuariActual = data.session.user;
    await carregarRol();
  } else {
    usuariActual = null; rolActual = null;
  }
  pintarZonaSessio();
}

async function carregarRol() {
  if (!usuariActual) { rolActual = null; return; }
  const { data, error } = await supabase
    .from('perfiles').select('rol').eq('id', usuariActual.id).limit(1);
  rolActual = (!error && data && data.length > 0) ? data[0].rol : 'miembro';
}

function estaLoguejat() { return usuariActual !== null; }

function pintarZonaSessio() {
  if (usuariActual) {
    el('btn-login').style.display = 'none';
    el('info-usuari').style.display = 'flex';
    let etiqueta = usuariActual.email;
    if (rolActual === 'admin') etiqueta += ' · admin';
    el('usuari-email').textContent = etiqueta;
  } else {
    el('btn-login').style.display = 'block';
    el('info-usuari').style.display = 'none';
  }
  // Avís d'anònim
  const avis = el('avis-anonim');
  if (avis) avis.style.display = estaLoguejat() ? 'none' : 'block';
}

function obrirModalLogin() {
  el('modal-login').style.display = 'flex';
  el('login-error').style.display = 'none';
  el('login-email').value = '';
  el('login-password').value = '';
  el('login-email').focus();
}
function tancarModalLogin() { el('modal-login').style.display = 'none'; }

async function ferLogin() {
  const email = el('login-email').value.trim();
  const password = el('login-password').value;
  if (!email || !password) { mostrarErrorLogin('Cal correu i contrasenya.'); return; }
  el('login-entrar').disabled = true;
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  el('login-entrar').disabled = false;
  if (error) { mostrarErrorLogin('Correu o contrasenya incorrectes.'); return; }
  usuariActual = data.user;
  await carregarRol();
  pintarZonaSessio();
  tancarModalLogin();
  carregarCarpeta(); // recarregar per mostrar botons d'edició
}

async function ferLogout() {
  const segur = confirm('Segur que vols tancar la sessió?');
  if (!segur) return;
  await supabase.auth.signOut();
  usuariActual = null; rolActual = null;
  pintarZonaSessio();
  carregarCarpeta(); // recarregar per amagar botons
}

function mostrarErrorLogin(msg) {
  const e = el('login-error'); e.textContent = msg; e.style.display = 'block';
}

// ---------------------------------------------------------------
//  CARPETA
// ---------------------------------------------------------------
async function carregarCarpeta() {
  if (!numCarpeta) { mostrarError('Cap carpeta indicada. Escaneja una carpeta amb NFC.'); return; }
  try {
    const { data: carpetes, error: e1 } = await supabase
      .from('carpetas').select('*').eq('numero', numCarpeta).limit(1);
    if (e1) throw e1;
    if (!carpetes || carpetes.length === 0) {
      mostrarError(`No existeix cap carpeta amb el número ${numCarpeta}.`); return;
    }
    carpetaActual = carpetes[0];

    const { data: cancons, error: e2 } = await supabase
      .from('canciones').select('*').order('id');
    if (e2) throw e2;

    const { data: relacions, error: e3 } = await supabase
      .from('carpeta_canciones').select('cancion_id').eq('carpeta_id', carpetaActual.id);
    if (e3) throw e3;

    const idsQueTe = new Set(relacions.map(r => r.cancion_id));
    const te = [], falta = [], sobra = [];
    cancons.forEach(c => {
      const laTe = idsQueTe.has(c.id);
      if (c.activa && !laTe) falta.push(c);
      else if (laTe && c.activa) te.push(c);
      else if (laTe && !c.activa) sobra.push(c);
    });
    pintarCarpeta(carpetaActual, te, falta, sobra);
  } catch (err) {
    mostrarError('Error carregant les dades: ' + (err.message || err));
  }
}

function pintarCarpeta(carpeta, te, falta, sobra) {
  el('carpeta-info').style.display = 'flex';
  el('carpeta-num').textContent = carpeta.numero;
  el('carpeta-nom').textContent = carpeta.nombre || `Carpeta ${carpeta.numero}`;
  const metaParts = [];
  if (carpeta.instrumento) metaParts.push(carpeta.instrumento);
  if (carpeta.voz) metaParts.push(carpeta.voz + ' veu');
  el('carpeta-meta').textContent = metaParts.join(' · ');

  el('n-te').textContent = te.length;
  el('n-falta').textContent = falta.length;
  el('n-sobra').textContent = sobra.length;
  el('c-te').textContent = te.length;
  el('c-falta').textContent = falta.length;
  el('c-sobra').textContent = sobra.length;

  // A "Et falta" -> botó Afegir. A "De més" i "Tens" -> botó Llevar.
  pintarLlista('llista-falta', falta, 'sec-falta', 'afegir');
  pintarLlista('llista-sobra', sobra, 'sec-sobra', 'llevar');
  pintarLlista('llista-te', te, 'sec-te', 'llevar');

  el('carregant').style.display = 'none';
  el('contingut').style.display = 'block';
}

function pintarLlista(idLlista, items, idSeccio, accio) {
  const ul = el(idLlista);
  ul.innerHTML = '';
  if (items.length === 0) { el(idSeccio).style.display = 'none'; return; }
  el(idSeccio).style.display = 'block';
  items.forEach(c => {
    const li = document.createElement('li');
    li.className = 'item';

    const info = document.createElement('div');
    info.className = 'info-cancó';
    info.innerHTML = `<span class="punt"></span><span>${escapar(c.titulo)}</span>`;
    li.appendChild(info);

    // Botó d'acció
    const btn = document.createElement('button');
    if (accio === 'afegir') {
      btn.className = 'btn-accio btn-afegir';
      btn.textContent = estaLoguejat() ? '+ Afegir' : '+ Demanar';
      btn.onclick = () => confirmarAccio('afegir', c);
    } else {
      btn.className = 'btn-accio btn-llevar';
      btn.textContent = estaLoguejat() ? 'Llevar' : 'Demanar llevar';
      btn.onclick = () => confirmarAccio('llevar', c);
    }
    li.appendChild(btn);
    ul.appendChild(li);
  });
}

// ---------------------------------------------------------------
//  ACCIONS (afegir / llevar) amb confirmació
// ---------------------------------------------------------------
let accioPendent = null; // { tipus, cancó }

function confirmarAccio(tipus, canco) {
  accioPendent = { tipus, canco };
  const loguejat = estaLoguejat();
  let titol, text;
  if (loguejat) {
    if (tipus === 'afegir') {
      titol = 'Afegir partitura';
      text = `Vols afegir <b>${escapar(canco.titulo)}</b> a la carpeta ${carpetaActual.numero}?`;
    } else {
      titol = 'Llevar partitura';
      text = `Vols llevar <b>${escapar(canco.titulo)}</b> de la carpeta ${carpetaActual.numero}?`;
    }
  } else {
    titol = 'Enviar sol·licitud';
    const acc = tipus === 'afegir' ? 'afegir' : 'llevar';
    text = `S'enviarà una sol·licitud per <b>${acc} ${escapar(canco.titulo)}</b>. Un responsable l'aprovarà.`;
  }
  el('conf-titol').textContent = titol;
  el('conf-text').innerHTML = text;
  el('modal-confirmar').style.display = 'flex';
}

function tancarConfirmar() {
  el('modal-confirmar').style.display = 'none';
  accioPendent = null;
}

async function executarAccio() {
  if (!accioPendent) return;
  const { tipus, canco } = accioPendent;
  el('conf-acceptar').disabled = true;

  try {
    if (estaLoguejat()) {
      // Edició directa
      if (tipus === 'afegir') {
        const { error } = await supabase.from('carpeta_canciones')
          .insert({ carpeta_id: carpetaActual.id, cancion_id: canco.id });
        if (error) throw error;
        await registrarLog('afegir', `Afegida "${canco.titulo}" a carpeta ${carpetaActual.numero}`);
        toast('Partitura afegida ✓', 'verd');
      } else {
        const { error } = await supabase.from('carpeta_canciones')
          .delete().eq('carpeta_id', carpetaActual.id).eq('cancion_id', canco.id);
        if (error) throw error;
        await registrarLog('llevar', `Llevada "${canco.titulo}" de carpeta ${carpetaActual.numero}`);
        toast('Partitura llevada ✓', 'verd');
      }
      tancarConfirmar();
      carregarCarpeta(); // refrescar
    } else {
      // Sol·licitud
      const { error } = await supabase.from('solicitudes').insert({
        carpeta_id: carpetaActual.id,
        cancion_id: canco.id,
        tipo: tipus === 'afegir' ? 'afegir' : 'llevar',
      });
      if (error) throw error;
      await registrarLog('sol·licitud', `Sol·licitud ${tipus} "${canco.titulo}" a carpeta ${carpetaActual.numero}`);
      toast('Sol·licitud enviada ✓', 'taronja');
      tancarConfirmar();
      // No recarreguem: l'anònim es queda igual
    }
  } catch (err) {
    toast('Error: ' + (err.message || 'no s\'ha pogut'), '');
    tancarConfirmar();
  } finally {
    el('conf-acceptar').disabled = false;
  }
}

// ---------------------------------------------------------------
//  UTILITATS
// ---------------------------------------------------------------
function escapar(t) {
  const d = document.createElement('div'); d.textContent = t; return d.innerHTML;
}
function mostrarError(msg) {
  el('carregant').style.display = 'none';
  const box = document.createElement('div');
  box.className = 'error-box'; box.textContent = msg;
  document.querySelector('main').appendChild(box);
}
let toastTimer = null;

async function registrarLog(accion, detalle) {
  try {
    await supabase.from('registros').insert({
      accion,
      detalle,
      usuario_id: usuariActual ? usuariActual.id : null,
      usuario_email: usuariActual ? usuariActual.email : 'anònim',
    });
  } catch (_) { /* si falla el log, no bloquegem l'acció */ }
}

function toast(msg, classe) {
  const t = el('toast');
  t.textContent = msg;
  t.className = 'toast' + (classe ? ' ' + classe : '');
  t.style.display = 'block';
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.style.display = 'none'; }, 2800);
}

// Scroll suau des dels recuadres del resum
document.querySelectorAll('.caixa[data-scroll]').forEach(caixa => {
  caixa.addEventListener('click', () => {
    const desti = el(caixa.dataset.scroll);
    if (desti && desti.style.display !== 'none') {
      desti.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
});

// ---------------------------------------------------------------
//  ARRENCADA
// ---------------------------------------------------------------
el('btn-login').addEventListener('click', obrirModalLogin);
el('btn-logout').addEventListener('click', ferLogout);
el('login-cancelar').addEventListener('click', tancarModalLogin);
el('login-entrar').addEventListener('click', ferLogin);
el('login-password').addEventListener('keydown', (e) => { if (e.key === 'Enter') ferLogin(); });
el('conf-cancelar').addEventListener('click', tancarConfirmar);
el('conf-acceptar').addEventListener('click', executarAccio);

comprovarSessio();
carregarCarpeta();
