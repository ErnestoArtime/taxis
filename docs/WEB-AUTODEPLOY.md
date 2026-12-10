# Publicación web automática

Un push a `main` inicia la validación normal y la compilación en GitHub. Solo si pasan se publica el frontal compilado en `eav-web-release`, con el commit de origen y un SHA-256. No se entregan APK, backend ni datos, y GitHub no dispone de credenciales del VPS.

El VPS comprueba la rama de entregas aproximadamente cada dos minutos. Su instalador local valida el manifiesto, los ficheros y el sitio; activa el directorio con un enlace atómico, guarda la versión anterior y vuelve a ella si falla la comprobación. El VPS no instala dependencias ni ejecuta código de despliegue de la rama. La configuración pública específica del entorno se conserva fuera del artefacto.

Para diagnosticar: comprobar el trabajo `publish-web` en Actions, el `release.json` de la rama de entregas y el marcador `/eav-web-release.json` servido en producción. Un commit más nuevo con CI fallida no reemplaza la versión sana. Las migraciones, credenciales, APIs y cambios de servidor son operaciones separadas.
