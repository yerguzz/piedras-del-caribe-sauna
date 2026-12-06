# Piedras del Caribe · conexión a Supabase

## 1. Crear el proyecto
1. Entra a https://supabase.com, crea una cuenta y un proyecto nuevo (plan gratuito sirve para empezar).
2. **Authentication → Providers → Email**: desactiva "Confirm email".
3. **Authentication → Users → Add user → Create new user** (marca "Auto Confirm User"). Crea estos 4:

| Email                          | Contraseña (mínimo 6 caracteres) |
|--------------------------------|----------------------------------|
| u1@piedrasdelcaribe.app        | la que quieras                   |
| u2@piedrasdelcaribe.app        | la que quieras                   |
| u3@piedrasdelcaribe.app        | la que quieras                   |
| u4@piedrasdelcaribe.app (Admin)| la que quieras                   |

## 2. Crear las tablas y los permisos
Abre **SQL Editor**, pega todo `supabase/schema.sql` y pulsa **Run**.

## 3. Conectar la app
En **Project Settings → API** copia *Project URL* y la clave *anon public* y pégalas en `config.js`.

## 4. Publicar
Sube la carpeta a cualquier hosting estático (Netlify, Vercel, GitHub Pages…) o ábrela desde un servidor local.
Todos los equipos abren la misma dirección y ven los mismos datos al instante.

## 5. Pasar los datos que ya tenías
En la versión anterior: Configuración → **Descargar respaldo**. En esta versión, entra como **Admin** →
Configuración → **Restaurar respaldo**. Los usuarios y contraseñas no se importan (se manejan en Supabase).

## Notas
- Las contraseñas ahora las guarda Supabase (cifradas); ya no están en el navegador. Mínimo 6 caracteres.
- Solo el Admin puede cambiar precios, nombres, productos, casilleros sin llave, restaurar o borrar registros;
  esto lo hace cumplir la base de datos, no solo la pantalla.
- Necesita internet. Si se cae, la pantalla avisa y reintenta sola; no cierres la ventana hasta que vuelva.
- Si dos equipos editan la misma cuenta al mismo tiempo, gana el último en guardar.
