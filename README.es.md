<h1 align="center">Website Auditor</h1>
<p align="center"><b>Le das la web de un negocio y te dice qué falla, dónde y cómo se arregla. Con nota, y sin regalarla.</b></p>
<p align="center"><a href="README.md">English</a> · Español</p>

![La portada de una auditoría: la nota general y siete columnas que dejan ver la web hasta donde llega cada nota](docs/portada.webp)

Abre la web en un ordenador y en un móvil, hace 120 comprobaciones y las reparte en siete apartados: diseño, velocidad, uso,
Google, accesibilidad, seguridad y contacto. Cada fallo sale señalado encima de la propia web, con lo que pasa, por qué importa
y cómo se arregla.

Lo hice para mis clientes de [Cuéllar Design](https://cuellardesign.es): quería llegar a una reunión con pruebas y no con opiniones.

![Mientras audita, el ordenador y el móvil recorren la web y los fallos van saliendo en la lista](docs/auditando.webp)

## Pruébalo

Necesitas Windows, [Node.js](https://nodejs.org) 22 o más nuevo y Chrome o Edge.

1. **[Descarga el ZIP](../../archive/refs/heads/main.zip)** y descomprímelo.
2. Doble clic en **`auditor.bat`**. La primera vez instala lo que le falta y hace **`Website Auditor.exe`**, que es lo que abrirás después.
3. Escribe una dirección. Una auditoría completa tarda uno o dos minutos.

Todo pasa en tu ordenador: no hace falta cuenta y no se sube nada a ningún sitio.

## La nota

![Un fallo de velocidad: el móvil tarda en la pantalla lo mismo que tarda la web de verdad](docs/fallo.webp)

- **Un 5 es lo normal.** La escala sale de medir 143 webs reales de negocios españoles, 35 de ellas también en velocidad. Un 8 es
  estar claramente por encima de ellas, no haber aprobado una lista.
- **Dos excepciones.** El diseño y la seguridad todavía no se han comparado con esas webs, así que su 5 es una estimación. Y en uso
  casi todas cumplen: ahí lo normal es un 9.
- **Un 10 no se pone nunca.** El máximo es 9,9: hay cosas que una máquina no sabe ver.
- **Un fallo grave pesa.** Aunque lo demás esté perfecto, una web que no cabe en el móvil no saca buena nota.
- **Lo dudoso no resta.** Lo que sale mal se repite, y solo cuenta si falla las dos veces. Lo que no puede asegurar te lo deja
  apuntado para que lo mires tú.
- **Lo que no se mide no cuenta.** Si de un apartado se ha podido medir poco, se queda sin nota o sin sobresaliente.

Si algo no es un fallo en ese caso concreto, lo quitas y la nota se recalcula.

El diseño también se mide, hasta donde se puede: tamaños de letra, colores, aire, alineación, fotos y botones. Si es bonita o fea
lo decides tú.

## El informe

![Tres hojas del informe en PDF](docs/informe.webp)

Con un botón sale en PDF o en un archivo HTML que se abre en cualquier sitio. La primera hoja se entiende sola y detrás va cada
apartado con sus fallos y un recorte de dónde están. Para que salga a tu nombre, cambia `config.json` y `app/logo.svg`.

## Desde la terminal

```bash
npm install
node auditar.mjs www.negocio.es --pdf
```

También valen `--nombre "Panadería Ejemplo"`, `--sin-velocidad`, `--paginas 0` y `--abrir`.

## Úsalo con cabeza

Mide webs tuyas o de quien te lo pida. Cada auditoría abre la portada unas cuantas veces y varias páginas de dentro, como haría una
visita con prisa. Si mides muchas seguidas del mismo alojamiento, puede tomarte por un ataque y bloquear tu conexión. Me pasó.

La velocidad se mide en tu ordenador simulando un móvil normal con 4G, así que cambia un poco de una vez a otra.

## Por dentro

Node sin nada que compilar. [Playwright](https://playwright.dev) abre el navegador, [axe-core](https://github.com/dequelabs/axe-core)
revisa la accesibilidad y [Lighthouse](https://github.com/GoogleChrome/lighthouse) mide la velocidad. Las demás comprobaciones, la
nota y el informe son propios. Las 120 reglas están en [`motor/reglas.mjs`](motor/reglas.mjs), cada una con lo que pesa.

`npm test` audita cuatro webs inventadas: una buena, dos malas y una llena de trampas para que se equivoque. Tarda cerca de un minuto.

La interfaz y el informe están solo en español y pensados para pantalla de ordenador.

## Licencia

[MIT](LICENSE). El logotipo de Cuéllar Design no entra en la licencia. Las letras son Bricolage Grotesque y Jost, con licencia
[SIL OFL](app/fuentes). Hecho por [Cuéllar Design](https://github.com/cuellardesign) con Claude.
