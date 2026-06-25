# MyPhotoCode V2 - Enterprise Platform (Documentación Detallada)

Plataforma corporativa integral diseñada para la gestión de flotas globales de fotomatones. Este sistema orquesta hardware, software, telemetría, facturación multitenant y marketing directo para propietarios de cabinas en todo el mundo.

---

## 🚀 1. Arquitectura y Stack Tecnológico

El proyecto está dividido en dos repositorios/carpetas fuertemente tipados:

### Frontend (Angular 18)
* **Arquitectura:** Aplicación SPA (Single Page Application) usando Standalone Components.
* **Estilos:** SCSS moderno con variables CSS para soportar temas oscuros/claros y diseños fluidos.
* **Estructura:** Dividido en 15 submódulos dentro de `src/app/pages/`.
* **Seguridad:** Uso de Guards (`AuthGuard`, `RoleGuard`) para bloquear el acceso a rutas no autorizadas directamente en el navegador.

### Backend (Node.js + Express.js)
* **API RESTful:** Estructurada en `routes/`, `controllers/` y `services/` (Patrón MVC).
* **Base de Datos:** MariaDB (MySQL) gestionada mediante **Prisma ORM**, garantizando type-safety en todas las consultas SQL.
* **Seguridad (Middlewares):**
  * `helmet`: Protege los headers HTTP.
  * `express-rate-limit`: Previene ataques DDoS y fuerza bruta.
  * `cors`: Configurado estrictamente para el dominio del frontend.
  * `JWT (JSON Web Tokens)`: Autenticación sin estado para validar cada petición a la API.

---

## 🔐 2. Control de Acceso Basado en Roles (RBAC Estricto)

El sistema soporta 6 roles, orquestados bajo el principio de **Multitenancy**: un usuario nunca puede leer datos generados por otro inquilino.

1. **Super Admin:** *God Mode*. Acceso irrestricto a facturación global, CRM, telemetría técnica, y despliegue de parches.
2. **Manufacturer:** Ingenieros y técnicos de hardware. Tienen acceso a la configuración de bajo nivel (Dev-Alerts, Components, Dongles) pero **no** a facturación ni fotos privadas.
3. **Distributor:** Gestores regionales comerciales. Ven un subconjunto global de datos filtrado únicamente por las cabinas que ellos han vendido a sus clientes.
4. **Owner:** El propietario final de las máquinas. Su interfaz está filtrada para mostrar **únicamente** lo que le pertenece: sus cabinas, sus eventos y su caja registradora.
5. **Customer:** El invitado a la fiesta. No accede al panel de control, solo a una ruta pública (`/gallery`) introduciendo un PIN.
6. **Consultant:** Perfil auditor de seguridad o contable. Tiene permisos transversales de **solo lectura**.

---

## 🧩 3. Desglose Técnico de los 15 Módulos

### 1. Home (Dashboard)
Panel de control visual.
* **KPIs Dinámicos:** Muestra ingresos, estado de máquinas online/offline y alertas recientes.
* **Marketing Slider:** Módulo publicitario en la cabecera del Owner. El Super Admin carga banners (ofertas, avisos) que rotan automáticamente en la vista del cliente para monetización directa.

### 2. Owners (CRM y Perfiles)
* Para administradores: Tabla CRM completa para dar de alta/baja a clientes.
* Para Owners: Redirige automáticamente a la vista **"Mi Perfil"** dividida en 3 pestañas dinámicas (Info, Direcciones, Contactos) para que autogestionen su cuenta sin molestar a soporte.

### 3. PhotoBooths (Flota)
El inventario de hardware (telemetría básica).
* Mapea cada máquina física en la calle con su dueño actual.
* Permite a los dueños asignar nombres comerciales (ej. "Cabina de Madera").

### 4. Events (Galerías)
El motor de generación de negocio.
* Los dueños planifican eventos futuros, asignando plantillas de diseño y creando PINs de acceso para los invitados.

### 5. Photos (Moderación)
* Visor masivo de imágenes subidas por el software C# de las cabinas. Permite la moderación manual y la descarga masiva en HD.

### 6. Dongles (Licencias Físicas)
* Módulo exclusivo de fábrica. Vincula números de serie de dispositivos USB antipiratería con IDs de cabinas en la base de datos para prevenir clonación de software.

### 7. Emails
* Editor de plantillas SMTP transaccionales. Los Owners personalizan los correos ("¡Aquí tienes el link a tus fotos de la boda!") que se envían a los invitados.

### 8. Components (Taller)
* Inventario de piezas físicas (cámaras Canon, pantallas, impresoras DNP).
* Trazabilidad de reparaciones y componentes en proceso de garantía (RMA).

### 9. Incidents (Ticketing)
* Helpdesk interno. Los Owners abren tickets cuando sufren averías de hardware/software, y el Manufacturer/Super Admin los atiende y cierra.

### 10. Dev-Alerts
* Logs de consola. Reporta errores del SO Windows o atascos mecánicos en tiempo real, permitiendo mantenimiento preventivo antes de que el cliente llame quejándose.

### 11. Manuals
* Biblioteca interactiva de PDFs técnicos (desmontaje, limpieza, calibración).

### 12. Templates
* Repositorio de marcos fotográficos (`.png`). Existirá un catálogo global del Super Admin y un catálogo privado subido por cada Owner.

### 13. Audits
* Motor de facturación. Consulta la recaudación económica diaria/mensual/anual de cada máquina. Las consultas de los Owners están fuertemente inyectadas con su `owner_id` para evitar fugas de datos comerciales.

### 14. F-Code (Bloqueos)
* Motor de cobros coercitivos. Genera códigos PIN aleatorios de 5 dígitos (y Tiradas de Gracia) que la cabina física necesita validar para seguir funcionando. 

### 15. Upgrades (Despliegue OTA)
* Panel de administración de parches `.exe`.
* **Canary Rollout:** Permite asignar la nueva versión de software solo a cabinas específicas de prueba (`allowedIds`) antes de liberar la actualización a la flota global.

---

## 🤖 4. Reglas de Negocio Automatizadas (Cron Jobs)

Para optimizar los costes de AWS/Hosting y cumplir estrictamente con el **RGPD** europeo, el backend implementa un servicio demonio (`node-cron`) que se ejecuta todas las madrugadas (00:00).

* **Soft Deletion (10 días):** Escanea la tabla de fotos. Toda foto con más de 10 días de antigüedad activa un borrado físico (`fs.unlinkSync`) del archivo `.jpg` en el servidor, liberando almacenamiento.
* **Hard Deletion (15 días):** Escanea nuevamente y ejecuta un `DELETE` en la tabla SQL mediante Prisma, eliminando para siempre el rastro (metadatos) de la foto de la base de datos.
