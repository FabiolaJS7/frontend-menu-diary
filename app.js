let mapa, marcador;
let restaurantes = [];

const zonaTabla = document.getElementById("zona-tabla");
const contador = document.getElementById("contador");
const overlay = document.getElementById("overlay");
const form = document.getElementById("form-restaurante");
const errorForm = document.getElementById("error-form");
const btnGuardar = document.getElementById("btn-guardar");

// ---------------------------------------------------------------
// Llamada genérica a la API admin (agrega el token automáticamente)
// ---------------------------------------------------------------
async function llamarApi(accion, datos) {
  const token = obtenerTokenValido();
  if (!token) return null; // ya redirigió al login

  const res = await fetch(RESTAURANTES_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, accion, datos }),
  });

  if (res.status === 401) {
    cerrarSesion();
    return null;
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Ocurrió un error inesperado");
  return data;
}

// ---------------------------------------------------------------
// Listado
// ---------------------------------------------------------------
async function cargarRestaurantes() {
  zonaTabla.innerHTML = '<p class="hint">Cargando restaurantes…</p>';
  try {
    const data = await llamarApi("listar", {});
    if (!data) return;
    restaurantes = data.restaurantes || [];
    pintarTabla();
  } catch (err) {
    zonaTabla.innerHTML = `<p class="error-msg">${err.message}</p>`;
  }
}

function pintarTabla() {
  contador.textContent = `${restaurantes.length} restaurante(s)`;

  if (restaurantes.length === 0) {
    zonaTabla.innerHTML = `
      <div class="vacio">
        <p>Todavía no hay restaurantes registrados.</p>
        <p>Usa "+ Nuevo restaurante" para agregar el primero.</p>
      </div>`;
    return;
  }

  const filas = restaurantes
    .map(
      (r) => `
    <tr>
      <td>${escapeHtml(r.nombre) || "—"}</td>
      <td>${escapeHtml(r.direccion) || "—"}</td>
      <td>${escapeHtml(r.categoria) || "—"}</td>
      <td>${escapeHtml(r.horario_open) || "—"}</td>
      <td>${escapeHtml(r.horario_close) || "—"}</td>
      <td>${escapeHtml(r.telefono_pago) || "—"}</td>
      <td>${escapeHtml(r.telefono_pago_nombre) || "—"}</td>
      <td><span class="badge ${r.activo ? "badge-activo" : "badge-inactivo"}">${r.activo ? "Activo" : "Inactivo"}</span></td>
      <td><button class="btn-link" data-editar="${r.restaurante_id}">Editar</button></td>
    </tr>
  `,
    )
    .join("");

  zonaTabla.innerHTML = `
    <table class="tabla-restaurantes">
      <thead>
        <tr>
          <th>Nombre</th>
          <th>Dirección</th>
          <th>Categoría</th>
          <th>Horario de apertura</th>
          <th>Horario de cierre</th>
          <th>Número de pago</th>
          <th>Nombre asociado para el pago</th>
          <th>Estado</th>
          <th></th>
        </tr>
      </thead>
      <tbody>${filas}</tbody>
    </table>`;

  zonaTabla.querySelectorAll("[data-editar]").forEach((btn) => {
    btn.addEventListener("click", () => abrirModal(btn.dataset.editar));
  });
}

function escapeHtml(str) {
  if (!str) return "";
  return str.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
}

// ---------------------------------------------------------------
// Mapa (Leaflet) — click o arrastre del pin actualiza lat/lng
// ---------------------------------------------------------------
function inicializarMapa() {
  mapa = L.map("mapa").setView(CENTRO_MAPA_DEFECTO, 13);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap",
    maxZoom: 19,
  }).addTo(mapa);

  marcador = L.marker(CENTRO_MAPA_DEFECTO, { draggable: true }).addTo(mapa);
  marcador.on("dragend", () => actualizarCoordenadas(marcador.getLatLng()));
  mapa.on("click", (e) => {
    marcador.setLatLng(e.latlng);
    actualizarCoordenadas(e.latlng);
  });
}

function actualizarCoordenadas(latlng) {
  document.getElementById("txt-lat").textContent = latlng.lat.toFixed(6);
  document.getElementById("txt-lng").textContent = latlng.lng.toFixed(6);
  form.dataset.lat = latlng.lat;
  form.dataset.lng = latlng.lng;
}

function moverMapaA(lat, lng, zoom = 16) {
  marcador.setLatLng([lat, lng]);
  mapa.setView([lat, lng], zoom);
  actualizarCoordenadas({ lat, lng });
}

// ---------------------------------------------------------------
// Buscar dirección en el mapa (geocoding vía Nominatim/OpenStreetMap)
// ---------------------------------------------------------------
document
  .getElementById("btn-buscar-direccion")
  .addEventListener("click", async () => {
    const direccion = document.getElementById("f-direccion").value.trim();
    const hint = document.getElementById("hint-geocoding");
    if (!direccion) {
      hint.textContent = "Escribe una dirección primero.";
      return;
    }
    hint.textContent = "Buscando…";
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(direccion)}`;
      const res = await fetch(url);
      const resultados = await res.json();
      if (resultados.length === 0) {
        hint.textContent =
          "No se encontró esa dirección. Ajusta el punto manualmente en el mapa.";
        return;
      }
      const { lat, lon } = resultados[0];
      moverMapaA(parseFloat(lat), parseFloat(lon));
      hint.textContent = "Punto ubicado. Ajústalo si no cayó exacto.";
    } catch (err) {
      hint.textContent =
        "No se pudo buscar la dirección. Ajusta el punto manualmente en el mapa.";
    }
  });

// ---------------------------------------------------------------
// Modal: abrir (nuevo o editar), cerrar
// ---------------------------------------------------------------
function abrirModal(restauranteId) {
  form.reset();
  document.getElementById("error-form").style.display = "none";
  document.getElementById("hint-geocoding").textContent = "";

  const r = restauranteId
    ? restaurantes.find(
        (x) => String(x.restaurante_id) === String(restauranteId),
      )
    : null;

  document.getElementById("modal-titulo").textContent = r
    ? "Editar restaurante"
    : "Nuevo restaurante";
  document.getElementById("f-restaurante-id").value = r ? r.restaurante_id : "";
  document.getElementById("f-nombre").value = r ? r.nombre : "";
  document.getElementById("f-direccion").value = r ? r.direccion : "";
  document.getElementById("f-categoria").value = r
    ? r.categoria
    : "Menú criollo";
  document.getElementById("f-horario_open").value = r ? r.horario_open : "";
  document.getElementById("f-horario_close").value = r ? r.horario_close : "";
  document.getElementById("f-phone_pay").value = r ? r.telefono_pago : "";
  document.getElementById("f-phone_pay_name").value = r ? r.telefono_pago_nombre : "";
  document.getElementById("f-activo").checked = r ? !!r.activo : true;

  overlay.classList.remove("oculto");

  // Leaflet necesita recalcular tamaño porque el mapa estaba oculto (display:none)
  setTimeout(() => {
    mapa.invalidateSize();
    if (r && r.latitud != null && r.longitud != null) {
      moverMapaA(r.latitud, r.longitud);
    } else {
      moverMapaA(CENTRO_MAPA_DEFECTO[0], CENTRO_MAPA_DEFECTO[1], 13);
    }
  }, 50);
}

function cerrarModal() {
  overlay.classList.add("oculto");
}

document
  .getElementById("btn-nuevo")
  .addEventListener("click", () => abrirModal(null));
document.getElementById("btn-cancelar").addEventListener("click", cerrarModal);

// ---------------------------------------------------------------
// Guardar (crear o actualizar)
// ---------------------------------------------------------------
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errorForm.style.display = "none";
  btnGuardar.disabled = true;
  btnGuardar.textContent = "Guardando…";

  const restauranteId = document.getElementById("f-restaurante-id").value;
  const datos = {
    restaurante_id: restauranteId || undefined,
    nombre: document.getElementById("f-nombre").value.trim(),
    direccion: document.getElementById("f-direccion").value.trim(),
    latitud: form.dataset.lat
      ? parseFloat(form.dataset.lat)
      : marcador.getLatLng().lat,
    longitud: form.dataset.lng
      ? parseFloat(form.dataset.lng)
      : marcador.getLatLng().lng,
    categoria: document.getElementById("f-categoria").value.trim(),
    horario_open: document.getElementById("f-horario_open").value.trim(),
    horario_close: document.getElementById("f-horario_close").value.trim(),
    phone_pay: document.getElementById("f-phone_pay").value.trim(),
    phone_pay_name: document.getElementById("f-phone_pay_name").value.trim(),
    activo: document.getElementById("f-activo").checked,
  };

  try {
    const accion = restauranteId ? "actualizar" : "crear";
    await llamarApi(accion, datos);
    cerrarModal();
    await cargarRestaurantes();
  } catch (err) {
    errorForm.textContent = err.message;
    errorForm.style.display = "block";
  } finally {
    btnGuardar.disabled = false;
    btnGuardar.textContent = "Guardar";
  }
});

// ---------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------
inicializarMapa();
cargarRestaurantes();
