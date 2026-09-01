import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://bqhzvyviagiwfvkyfxio.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJxaHp2eXZpYWdpd2Z2a3lmeGlvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc0MzI5NDgsImV4cCI6MjEwMzAwODk0OH0.jaV9-Adivkg7wZYDxPuR9NHzidEp1pW-Nj9dEshXaTc';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const el = (id) => document.getElementById(id);
let usuari = null, rol = null;

async function iniciar() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    el('carregant').style.display = 'none';
    el('no-permes').style.display = 'block';
    return;
  }
  usuari = data.session.user;
  const { data: p } = await supabase.from('perfiles').select('rol').eq('id', usuari.id).limit(1);
  rol = (p && p.length > 0) ? p[0].rol : 'miembro';

  el('carregant').style.display = 'none';
  el('contingut').style.display = 'block';
  if (rol === 'admin') {
    el('tab-cataleg').style.display = 'block';
    el('tab-logs').style.display = 'block';
  }
  carregarSolicituds();
}

// ---- PESTANYES ----
document.querySelectorAll('.tab').forEach(t => {
  t.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(x => x.classList.remove('actiu'));
    t.classList.add('actiu');
    const tab = t.dataset.tab;
    el('panel-solicituds').style.display = tab === 'solicituds' ? 'block' : 'none';
    el('panel-cataleg').style.display = tab === 'cataleg' ? 'block' : 'none';
    el('panel-logs').style.display = tab === 'logs' ? 'block' : 'none';
    if (tab === 'cataleg') carregarCataleg();
    if (tab === 'logs') carregarLogs();
  });
});

// ---- SOL·LICITUDS ----
async function carregarSolicituds() {
  const { data: sols, error } = await supabase
    .from('solicitudes')
    .select('id, tipo, carpeta_id, cancion_id, created_at')
    .eq('estado', 'pendiente')
    .order('created_at', { ascending: false });
  if (error) { toast('Error carregant sol·licituds', ''); return; }

  const ul = el('llista-solicituds');
  ul.innerHTML = '';
  if (!sols || sols.length === 0) {
    el('solicituds-buit').style.display = 'block';
    return;
  }
  el('solicituds-buit').style.display = 'none';

  // Carreguem noms de cançons i carpetes per mostrar-los
  const { data: cancons } = await supabase.from('canciones').select('id, titulo');
  const { data: carpetes } = await supabase.from('carpetas').select('id, numero');
  const mapC = {}; (cancons||[]).forEach(c => mapC[c.id] = c.titulo);
  const mapF = {}; (carpetes||[]).forEach(f => mapF[f.id] = f.numero);

  sols.forEach(s => {
    const li = document.createElement('li');
    li.className = 'item';
    const accio = s.tipo === 'afegir' ? '➕ Afegir' : '➖ Llevar';
    const titol = mapC[s.cancion_id] || '?';
    const numF = mapF[s.carpeta_id] || '?';
    li.innerHTML = `
      <div class="info-cancó" style="flex-direction:column; align-items:flex-start; gap:2px">
        <span><b>${accio}</b> ${escapar(titol)}</span>
        <span style="font-size:0.8rem; color:#888">Carpeta ${numF}</span>
      </div>`;
    const botons = document.createElement('div');
    botons.style.cssText = 'display:flex; gap:6px; flex-shrink:0';
    const bApr = document.createElement('button');
    bApr.className = 'btn-accio btn-afegir'; bApr.textContent = '✓';
    bApr.onclick = () => resoldre(s, titol, numF, true);
    const bReb = document.createElement('button');
    bReb.className = 'btn-accio btn-llevar'; bReb.textContent = '✗';
    bReb.onclick = () => resoldre(s, titol, numF, false);
    botons.appendChild(bApr); botons.appendChild(bReb);
    li.appendChild(botons);
    ul.appendChild(li);
  });
}

async function resoldre(sol, titol, numF, aprovar) {
  confirmar(
    aprovar ? 'Aprovar sol·licitud' : 'Rebutjar sol·licitud',
    aprovar
      ? `Aprovar <b>${sol.tipo} "${escapar(titol)}"</b> a carpeta ${numF}? S'aplicarà el canvi.`
      : `Rebutjar la sol·licitud de <b>${sol.tipo} "${escapar(titol)}"</b>?`,
    async () => {
      try {
        if (aprovar) {
          // Aplicar el canvi a carpeta_canciones
          if (sol.tipo === 'afegir') {
            await supabase.from('carpeta_canciones')
              .insert({ carpeta_id: sol.carpeta_id, cancion_id: sol.cancion_id });
          } else {
            await supabase.from('carpeta_canciones')
              .delete().eq('carpeta_id', sol.carpeta_id).eq('cancion_id', sol.cancion_id);
          }
          await supabase.from('solicitudes').update({ estado: 'aprobada' }).eq('id', sol.id);
          await log('aprovar', `Aprovada sol·licitud ${sol.tipo} "${titol}" carpeta ${numF}`);
          toast('Sol·licitud aprovada ✓', 'verd');
        } else {
          await supabase.from('solicitudes').update({ estado: 'rechazada' }).eq('id', sol.id);
          await log('rebutjar', `Rebutjada sol·licitud ${sol.tipo} "${titol}" carpeta ${numF}`);
          toast('Sol·licitud rebutjada', 'taronja');
        }
        carregarSolicituds();
      } catch (e) {
        toast('Error: ' + (e.message || ''), '');
      }
    }
  );
}

// ---- CATÀLEG ----
async function carregarCataleg() {
  const { data: cancons } = await supabase.from('canciones').select('*').order('id');
  const ul = el('llista-cataleg');
  ul.innerHTML = '';
  (cancons||[]).forEach(c => {
    const li = document.createElement('li');
    li.className = 'item';
    li.innerHTML = `<div class="info-cancó"><span class="punt" style="background:${c.activa ? 'var(--verd)' : '#ccc'}"></span><span>${escapar(c.titulo)}</span></div>`;
    const botons = document.createElement('div');
    botons.style.cssText = 'display:flex; gap:6px; flex-shrink:0';
    // Activar/desactivar
    const bAct = document.createElement('button');
    bAct.className = 'btn-accio ' + (c.activa ? 'btn-llevar' : 'btn-afegir');
    bAct.textContent = c.activa ? 'Desactivar' : 'Activar';
    bAct.onclick = () => toggleActiva(c);
    // Esborrar
    const bDel = document.createElement('button');
    bDel.className = 'btn-accio btn-llevar'; bDel.textContent = '🗑';
    bDel.onclick = () => esborrarCanco(c);
    botons.appendChild(bAct); botons.appendChild(bDel);
    li.appendChild(botons);
    ul.appendChild(li);
  });
}

async function toggleActiva(c) {
  try {
    await supabase.from('canciones').update({ activa: !c.activa }).eq('id', c.id);
    await log('cataleg', `${c.activa ? 'Desactivada' : 'Activada'} "${c.titulo}" al catàleg`);
    toast('Catàleg actualitzat ✓', 'verd');
    carregarCataleg();
  } catch (e) { toast('Error', ''); }
}

function esborrarCanco(c) {
  confirmar('Esborrar cançó',
    `Esborrar <b>"${escapar(c.titulo)}"</b> del catàleg? S'eliminarà de totes les carpetes.`,
    async () => {
      try {
        await supabase.from('canciones').delete().eq('id', c.id);
        await log('cataleg', `Esborrada "${c.titulo}" del catàleg`);
        toast('Cançó esborrada', 'taronja');
        carregarCataleg();
      } catch (e) { toast('Error', ''); }
    });
}

el('btn-afegir-canco').addEventListener('click', async () => {
  const titol = el('nova-canco').value.trim();
  if (!titol) return;
  try {
    await supabase.from('canciones').insert({ titulo: titol, activa: true });
    await log('cataleg', `Afegida "${titol}" al catàleg`);
    el('nova-canco').value = '';
    toast('Cançó afegida ✓', 'verd');
    carregarCataleg();
  } catch (e) { toast('Error afegint', ''); }
});

// ---- LOGS ----
async function carregarLogs() {
  const { data: logs } = await supabase
    .from('registros').select('*').order('created_at', { ascending: false }).limit(100);
  const ul = el('llista-logs');
  ul.innerHTML = '';
  (logs||[]).forEach(r => {
    const li = document.createElement('li');
    li.className = 'item';
    const data = new Date(r.created_at).toLocaleString('ca-ES', {day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
    li.innerHTML = `<div class="info-cancó" style="flex-direction:column; align-items:flex-start; gap:2px">
        <span>${escapar(r.detalle || r.accion)}</span>
        <span style="font-size:0.78rem; color:#888">${escapar(r.usuario_email || 'anònim')} · ${data}</span>
      </div>`;
    ul.appendChild(li);
  });
}

// ---- UTILITATS ----
async function log(accion, detalle) {
  try {
    await supabase.from('registros').insert({
      accion, detalle,
      usuario_id: usuari ? usuari.id : null,
      usuario_email: usuari ? usuari.email : 'anònim',
    });
  } catch (_) {}
}
function escapar(t) { const d = document.createElement('div'); d.textContent = t; return d.innerHTML; }
let toastTimer = null;
function toast(msg, classe) {
  const t = el('toast'); t.textContent = msg;
  t.className = 'toast' + (classe ? ' ' + classe : '');
  t.style.display = 'block';
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.style.display = 'none', 2800);
}

// Modal de confirmació reutilitzable
let accepta = null;
function confirmar(titol, textHtml, onAccepta) {
  el('conf-titol').textContent = titol;
  el('conf-text').innerHTML = textHtml;
  el('modal-confirmar').style.display = 'flex';
  accepta = onAccepta;
}
el('conf-cancelar').addEventListener('click', () => { el('modal-confirmar').style.display = 'none'; accepta = null; });
el('conf-acceptar').addEventListener('click', async () => {
  el('modal-confirmar').style.display = 'none';
  if (accepta) await accepta();
  accepta = null;
});

iniciar();
