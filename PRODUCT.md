# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Uso personal de un coro de iglesia en Guatemala. Todos los usuarios usan la app en el celular:
- **Director** (rol `director`): revisa la semana, quién es elegible para subir el domingo, reportes, auditoría, usuarios y permisos. También puede pasar lista.
- **Encargado de oraciones** (rol `oraciones`): pasa lista en las oraciones de 5am, 9am y 6pm, a veces de madrugada.
- **Encargado de repasos** (rol `repasos`): pasa lista en los ensayos (lunes, miércoles y sábado).

## Product Purpose
Controlar la asistencia del coro a oraciones y ensayos, y calcular cada semana quién cumple los requisitos para "subir" (cantar) en la Escuela Dominical. Éxito = pasar lista en segundos, sin errores, y saber al instante quién sube.

## Operating Context
- Se pasa lista en el momento, de pie, con una mano, a menudo con poca luz (5am) o en el templo.
- La semana va de domingo a sábado; zona horaria Guatemala (UTC-6).
- Sesiones: Oración 5am (`am_prayer`), Oración 9am (`morning_prayer`), Oración 6pm (`pm_prayer`), Ensayo (`rehearsal`, solo lun/mié/sáb).
- Voces: Sopranos, Segundas, Tenores, Bajos.
- Regla de elegibilidad: 5am ≥ 2, total de oraciones (5am+9am+6pm) ≥ 6, ensayos ≥ 2. Un permiso de ausencia cubre un requisito (5am/ensayo) o suma +1 (6pm/9am).
- El director exporta imágenes (PNG) del reporte y elegibles para compartir por WhatsApp, y proyecta la lista de quién sube ("Presentación").

## Capabilities and Constraints
- Frontend React 19 + Vite + TypeScript, react-router, axios, date-fns, lucide-react, html2canvas. Desplegado gratis (Render/Vercel); backend NestJS + Prisma en Neon gratis (arranque en frío lento).
- Todo el texto de la interfaz en español.
- Debe conservar todas las rutas, endpoints y reglas actuales.

## Brand Commitments
Nombre: ChoirTrack ("Coro" en la interfaz). Sin logo ni paleta obligatoria; el usuario pidió un look nuevo que reemplace el morado y los emojis.

## Evidence on Hand
Miembros reales del coro en la base de datos (ver `backend/prisma/seed.ts`). No hay testimonios ni assets gráficos.

## Product Principles
1. Pasar lista primero: la acción más frecuente debe ser la más rápida y obvia.
2. Una mirada basta: estado (registrado / pendiente / elegible) legible sin leer párrafos.
3. Consistencia entre pantallas: mismo vocabulario de botones, colores de estado y voces.
4. Tolerante al error: confirmar antes de guardar, poder corregir después.

## Accessibility & Inclusion
Objetivos táctiles grandes (≥ 44px), buen contraste en exteriores y de madrugada, texto legible para personas mayores.
