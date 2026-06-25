# MyPhotoCode V2 - Project Concepts & Business Logic

Este documento detalla los **conceptos de alto nivel** (Business Concepts & System Design) que rigen la filosofía de la plataforma. Va más allá del código y explica *por qué* el sistema está diseñado así.

---

## 1. Modelo de Negocio (B2B2C y SaaS)
MyPhotoCode no es solo una web, es el núcleo de un modelo de negocio híbrido:
* **B2B (Business to Business):** Tú (Super Admin) vendes/alquilas máquinas a empresas de eventos (Owners). La plataforma es la herramienta que les das para que operen sus negocios.
* **B2C (Business to Consumer):** La plataforma ofrece una cara pública (`/gallery`) para que el invitado final de la boda consuma el producto (las fotos).
* **SaaS (Software as a Service):** En lugar de vender la máquina y olvidarte, los Owners dependen de tu nube para funcionar. Esto te permite cobrar suscripciones recurrentes y lanzar publicidad cruzada (mediante el Slider del Home).

## 2. La Cabina como un dispositivo "IoT" (Internet of Things)
En el corazón de la plataforma, cada fotomatón es un dispositivo IoT. 
* **Edge Computing:** El PC de la cabina (C#) hace el trabajo pesado (captura de cámara, renderizado de plantillas, impresión física).
* **Sync Inteligente:** La cabina no necesita internet constante. Trabaja en local y cuando pilla WiFi, lanza un volcado masivo a la API de Node.js (sube fotos, reporta ventas, alerta de baja tinta y se descarga parches de actualización).

## 3. Seguridad Hardware-Lock (Dongles)
A diferencia de un software web tradicional, aquí hay hardware físico involucrado.
El sistema usa llaves USB físicas (Dongles) vinculadas a la Base de Datos. Aunque alguien robe el disco duro de una cabina y copie el software C#, la API de Node.js rechazará cualquier foto o conexión si el PC no tiene el Dongle físico emparejado criptográficamente en la tabla `Fcode_dongle`.

## 4. Control Financiero Coercitivo (F-Code y Grace Plays)
Un concepto de ingeniería financiera brillante.
Dado que la máquina está físicamente en posesión del Owner, ¿cómo garantizas que pague sus cuotas de alquiler/software?
* **Bloqueo a nivel de API:** El sistema no solo bloquea la web, bloquea la máquina física. 
* **Periodo de Gracia (Grace Plays):** Para no arruinar un evento en vivo (ej. una boda en curso), la cabina permite 15 "Grace Plays" tras caducar su licencia. Una vez agotados, la pantalla se va a negro.
* **Validación Offline (Event Sourcing):** El PIN de reactivación es de un solo uso y se basa en un registro histórico inmutable (event sourcing).

## 5. Telemetría y Mantenimiento Predictivo (Dev-Alerts)
La plataforma implementa un sistema de control pasivo (Dev-Alerts y Components).
* **Mantenimiento Predictivo:** En lugar de esperar a que el cliente (Owner) llame enfadado porque la máquina no va, el Manufacturer puede ver en los logs ("Alerta de Papel Bajo" o "Sensor USB Fallando") que la máquina va a fallar antes de que suceda, enviando un recambio preventivo y mejorando el servicio premium.

## 6. Despliegues "Canary" (Upgrades OTA)
Enviar una actualización de software (.exe) a 2,000 máquinas a la vez es un riesgo gigantesco. Si hay un bug, destruyes 2,000 eventos de golpe.
* **El Concepto:** El sistema de "Upgrades" usa una matriz `allowedIds`. Al subir la versión 5.0, el Super Admin solo "autoriza" a 3 máquinas específicas de prueba a descargarla. Si esas 3 máquinas operan bien durante una semana, el Super Admin retira el filtro y la actualización se despliega como una ola al resto del mundo de forma segura y silenciosa (Over The Air).

---
*Este documento sirve como guía conceptual para arquitectos de software, inversores o directores de producto que necesiten comprender la profundidad de la plataforma MyPhotoCode.*
