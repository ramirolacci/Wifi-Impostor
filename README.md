<div align="center">
  <img src="frontend/public/logo.svg" alt="WiFi Impostor Logo" width="72" height="72" />
  <h1>WiFi Impostor</h1>
  <p>
    <strong>Monitor local de red Wi-Fi, latencia en tiempo real y detección de dispositivos desconocidos para Windows.</strong>
  </p>
  <p>
    <img src="https://img.shields.io/badge/python-%233670A0.svg?style=for-the-badge&logo=python&logoColor=ffdd54" alt="Python 3.12" />
    <img src="https://img.shields.io/badge/fastapi-%23009688.svg?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
    <img src="https://img.shields.io/badge/react-%2320232a.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB" alt="React 18" />
    <img src="https://img.shields.io/badge/typescript-%23007ACC.svg?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=flat-square&logo=windows&logoColor=white" alt="Windows" />
  </p>
</div>

---

## Descripción

**WiFi Impostor** es una aplicación de escritorio y web local diseñada para auditar tu propia red Wi-Fi en Windows. Permite visualizar parámetros técnicos de la conexión, medir la latencia hacia el router e Internet en tiempo real y detectar dispositivos conectados mediante escaneo de subred y tabla ARP, alertando ante equipos desconocidos.

> **Enfoque defensivo:** la aplicación no utiliza técnicas ofensivas ni intrusivas (como *ARP spoofing* o paquetes *deauth*). Para bloquear un dispositivo no deseado, identifica su dirección MAC y facilita el acceso directo al panel de administración de tu router para aplicar filtrado MAC.

---

## Características principales

- **Telemetría Wi-Fi completa:** SSID, banda (2.4 / 5 / 6 GHz), canal, estándar (`802.11ax/ac/n`), intensidad de señal, velocidad de enlace RX/TX, seguridad (WPA2/WPA3), IP local, puerta de enlace, DNS e IP pública.
- **Monitor de latencia y salud:** gráfico en tiempo real comparando ping al router (LAN) vs. Internet (`1.1.1.1`), cálculo de **jitter** y **porcentaje de pérdida de paquetes**.
- **Radar de dispositivos e intrusos:** *ping sweep* concurrente + lectura de tabla ARP + resolución de hostname + identificación de fabricante por prefijo MAC (OUI), incluyendo detección de MACs privadas/aleatorias.
- **Inventario persistente en SQLite:** asigná alias a tus equipos, marcalos como **Conocidos** o **Desconocidos**, filtrá por estado y consultá el historial de alertas.
- **Modo Oscuro y Modo Claro:** interfaz adaptable con switch Sol/Luna y preferencia persistente.
- **Ejecutable portable (`.exe`):** empaquetado con **PyWebView + PyInstaller** para ejecutarlo como aplicación de escritorio independiente sin abrir consola ni editor.

---

## Galería

| Dashboard y Escáner de Red | Historial de Alertas y Eventos |
| :---: | :---: |
| ![Dashboard Modo Oscuro](docs/screenshots/dashboard-dark.png) | ![Historial de Alertas y Eventos](docs/screenshots/events-log.png) |

---

## Arquitectura del proyecto

```text
Wifi.Impostor/
├── backend/
│   ├── app/
│   │   ├── main.py              # Servidor FastAPI + servido estático del frontend
│   │   ├── config.py            # Rutas, puertos y parámetros de escaneo
│   │   ├── database.py          # Esquema y conexión SQLite
│   │   ├── models.py            # Modelos Pydantic v2
│   │   ├── routers/network.py   # Endpoints REST (/api/...)
│   │   └── services/
│   │       ├── wifi_info.py     # Parser de netsh wlan e ipconfig (ES/EN)
│   │       ├── latency.py       # Medición de ping, jitter y pérdida
│   │       ├── scanner.py       # Ping sweep, tabla ARP y detección de intrusos
│   │       └── oui_db.py        # Base local de fabricantes por OUI
│   ├── tests/                   # Tests unitarios (pytest)
│   ├── desktop_app.py           # Punto de entrada PyWebView para .exe
│   ├── requirements.txt
│   └── requirements-desktop.txt
├── frontend/                    # Interfaz React + Vite + TypeScript
├── start.ps1                    # Lanzador local (Chrome / Edge --app)
└── build-exe.ps1                # Script para generar WiFi Impostor.exe
```

---

## Instalación y uso (Desarrollo)

### Requisitos
- **Windows 10 / 11**
- **Python 3.12+**
- **Node.js 20+** y **pnpm**

### 1. Configurar Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
```

### 2. Compilar Frontend
```powershell
cd frontend
pnpm install
pnpm run build
```

### 3. Iniciar la aplicación
Desde la raíz del proyecto:
```powershell
.\start.ps1
```

### 4. Ejecutar tests unitarios
```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```

---

## Generar ejecutable portable (`.exe`)

Para compilar una versión independiente (`backend/dist/WiFi Impostor.exe`):

```powershell
.\backend\.venv\Scripts\pip.exe install -r .\backend\requirements-desktop.txt
.\build-exe.ps1
```

El ejecutable almacena su base de datos local en `%LOCALAPPDATA%\WiFi Impostor\wifi_impostor.db`.

---

## Privacidad y seguridad

- Todo el análisis se ejecuta **100% en tu red local**; no se envían listas de dispositivos ni direcciones MAC a servidores externos.
- El archivo `.gitignore` excluye bases de datos locales (`backend/data/`, `*.db`), entornos virtuales y dependencias para evitar exponer información sensible al subir cambios a GitHub.
