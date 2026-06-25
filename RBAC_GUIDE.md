# Guía Definitiva de Arquitectura y RBAC (Para Nuevo Chat / Desarrollador)

Este documento es tu "chuleta" (Cheat Sheet) maestra. Si vas a empezar un chat nuevo con otra IA o a meter a un programador nuevo en el proyecto, **solo tienes que pasarle este texto** para que entienda exactamente cómo está programado tu sistema.

---

## 1. El Concepto Core: RBAC + Multitenancy
El sistema usa **Control de Acceso Basado en Roles (RBAC)** combinado con **Multitenancy**. 
Esto significa que no basta con bloquear rutas web; la Base de Datos DEBE filtrar los datos inyectando el ID del usuario logueado en la consulta SQL para que el `owner` solo vea sus máquinas y su dinero.

**Los Roles Existentes (Niveles Jerárquicos):**
1. `super`: Nivel 1. God mode. Acceso total a todo el mundo.
2. `manufacturer`: Nivel 2. Acceso a hardware/talleres, pero sin acceso a facturación o clientes.
3. `distributor`: Nivel 3. Acceso global pero filtrado a su región (solo clientes y cabinas que él vendió).
4. `owner`: Nivel 4. El cliente final. Acceso estrictamente privado a su propio entorno (sus cabinas, sus eventos).
5. `customer`: Nivel 5. El invitado de la fiesta (solo entra con PIN a `/gallery`).
6. `consultant`: Nivel 6. Perfil externo de solo lectura (Auditoría).

*(Nota: Si se crea un rol nuevo, debes decidir su Nivel y qué ve y qué no ve basándote en esta lógica).*

---

## 2. Matriz Exhaustiva de Permisos (Por Sección y Rol)

Esta es la tabla de verdad absoluta de qué rol tiene acceso a qué sección y con qué permisos:

### 🏠 1. Home
* **Super:** Panel global (todas las métricas). Subida de fotos del Slider de Anuncios.
* **Manufacturer:** Métricas de fabricación (alertas, hardware).
* **Distributor:** Métricas de su región (ventas de su zona).
* **Owner:** Métricas exclusivas de sus cabinas. Visualiza el Slider de Anuncios rotativo.
* **Customer:** Pantalla básica de Login/PIN.
* **Consultant:** Dashboard financiero (solo lectura).

### 👥 2. Owners (CRM)
* **Super:** CRUD completo (Crea, edita, borra cualquier cliente).
* **Manufacturer:** *Sin acceso*.
* **Distributor:** Lista y gestiona a los Owners de su región.
* **Owner:** Modo "Mi Perfil" (solo edita su propia contraseña y datos fiscales). No ve la tabla.
* **Customer:** *Sin acceso*.
* **Consultant:** Solo lectura de todos los perfiles para auditoría.

### 📷 3. PhotoBooths (Inventario)
* **Super:** Gestión total de las 2,670 máquinas a nivel mundial.
* **Manufacturer:** Acceso técnico (vincular hardware nuevo).
* **Distributor:** Ve el inventario de las cabinas vendidas a sus clientes.
* **Owner:** Ve y edita (nombre) solo las cabinas que ha comprado.
* **Customer:** *Sin acceso*.
* **Consultant:** Solo lectura del inventario global.

### 🎉 4. Events
* **Super:** Control global. Puede borrar eventos mundiales.
* **Manufacturer:** *Sin acceso*.
* **Distributor:** Ve estadísticas de eventos en su región.
* **Owner:** Crea, edita y borra sus propios eventos.
* **Customer:** Acceso mediante PIN a la galería de "su" fiesta.
* **Consultant:** Solo lectura de métricas de eventos.

### 🖼️ 5. Photos
* **Super:** Acceso y moderación global.
* **Manufacturer / Distributor:** *Sin acceso*.
* **Owner:** Modera y descarga las fotos de sus máquinas.
* **Customer:** Accede a la galería pública.
* **Consultant:** Solo lectura.

### 🔑 6. Dongles
* **Super:** Generación y gestión de licencias USB.
* **Manufacturer:** Graba y vincula dongles en fábrica.
* **El resto:** *Sin acceso*.

### ✉️ 7. Emails
* **Super:** Configuración SMTP global.
* **Owner:** Edita las plantillas de correo para sus invitados.
* **El resto:** *Sin acceso*.

### 🔧 8. Components
* **Super / Manufacturer:** Inventario global de piezas, pantallas, impresoras y trazabilidad de taller (RMA).
* **El resto:** *Sin acceso*.

### 🚨 9. Incidents
* **Owner:** Abre tickets de soporte técnico.
* **Distributor:** Soporte técnico de Nivel 1.
* **Super / Manufacturer:** Reciben tickets graves, asignan recambios y cierran tickets (Nivel 2).
* **Consultant:** Solo lectura.

### ⚡ 10. Dev-Alerts
* **Super / Manufacturer:** Logs puros (SO Windows, atascos de papel) para mantenimiento predictivo.
* **El resto:** *Sin acceso*.

### 📖 11. Manuals
* **Super / Manufacturer:** Sube PDFs.
* **Distributor / Owner:** Descarga manuales operativos.

### 🎨 12. Templates
* **Super / Manufacturer:** Sube el catálogo de marcos base globales.
* **Owner:** Sube sus propios PNGs personalizados para sus bodas.

### 🔍 13. Audits
* **Super:** Recaudación global.
* **Distributor:** Recaudación global de su región.
* **Owner:** Recaudación exclusiva de sus máquinas (multitenant estricto).
* **Consultant:** Auditoría global (solo lectura).

### 💾 14. F-Code (Bloqueos Financieros)
* **Super:** Genera el PIN aleatorio y gestiona los "Grace Plays".
* **El resto:** *Sin acceso absoluto*.

### 🚀 15. Upgrades (Actualizaciones OTA)
* **Super / Manufacturer:** Sube los parches `.exe` y despliega versiones con la estrategia "Canary Rollout" (usando `allowedIds`).
* **El resto:** *Sin acceso*.

---

## 3. Reglas de Negocio Automatizadas (Cron Jobs)
Para cumplir con la RGPD europea y ahorrar espacio en disco, el servidor cuenta con un `node-cron` configurado en `backend/src/services/photo-cleanup.service.ts`:
* **Soft Delete (10 días):** Elimina el archivo físico JPG del servidor.
* **Hard Delete (15 días):** Ejecuta un DELETE en SQL de la tabla `photos` y `photo_files`.

---

### Instrucciones Críticas para la IA / Desarrollador:
> *"Si acabas de unirte a este proyecto, tu trabajo es respetar estrictamente los Middlewares de JWT en Node.js (`authorizeLevel`), asegurar que todas las consultas SQL (Prisma) de los controladores usen la inyección Multitenant (`buildOwnerFilterCondition`), y mantener la experiencia SPA en Angular usando Guards para proteger las rutas. Todas las interfaces visuales deben ceñirse a la Matriz de Permisos detallada en la sección 2."*
