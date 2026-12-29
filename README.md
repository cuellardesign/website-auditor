<h1 align="center">Website Auditor</h1>
<p align="center"><b>Give it a business website. It tells you what's wrong, where, and how to fix it. With a grade it doesn't hand out for free.</b></p>
<p align="center">English · <a href="README.es.md">Español</a></p>

![An audit's front page: the overall grade and seven columns that reveal the website up to each grade](docs/portada.webp)

It opens the site on a desktop and on a phone, runs 120 checks and sorts them into seven areas: design, speed, usability, Google,
accessibility, security and contact. Every problem is marked on the site itself, with what happens, why it matters and how to fix it.

I built it for my clients at [Cuéllar Design](https://cuellardesign.es), to walk into a meeting with evidence instead of opinions.

> The app and its reports are in Spanish only, and made for a desktop screen.

![While it audits, the computer and the phone go through the site and problems appear in the list](docs/auditando.webp)

## Try it

You need Windows, [Node.js](https://nodejs.org) 22 or newer, and Chrome or Edge.

1. **[Download the ZIP](../../archive/refs/heads/main.zip)** and extract it.
2. Double-click **`auditor.bat`**. The first run installs what's missing and builds **`Website Auditor.exe`**, which is what you open from then on.
3. Type an address. A full audit takes a minute or two.

Everything runs on your computer. No account, nothing uploaded.

## The grade

![A speed problem: the phone on screen takes as long to load as the real website](docs/fallo.webp)

- **5 is normal.** The scale comes from measuring 143 real Spanish business websites, 35 of them for speed too. An 8 means
  clearly better than those, not that a checklist was passed.
- **Two exceptions.** Design and security haven't been compared with those sites yet, so their 5 is an estimate. And in usability
  almost everyone does fine: there, normal is a 9.
- **Nobody gets a 10.** The top grade is 9.9, because some things a machine can't see.
- **Serious problems weigh.** However good the rest is, a site that doesn't fit on a phone won't get a good grade.
- **Doubts don't count against you.** Whatever fails is checked again and only counts if it fails twice. What it can't be sure of
  is left as a note for you to check.
- **What wasn't measured doesn't count.** If too little of an area could be measured, it gets no grade, or no top grade.

If something isn't really a problem in your case, dismiss it and the grade is worked out again.

Design is measured too, as far as it can be: type sizes, colours, spacing, alignment, photos and buttons. Whether it's beautiful is
up to you.

## The report

![Three pages of the PDF report](docs/informe.webp)

One click gives you a PDF or a single HTML file that opens anywhere. The first page stands on its own; after it comes each area with
its problems and a crop showing where they are. To put your name on it, change `config.json` and `app/logo.svg`.

## From the terminal

```bash
npm install
node auditar.mjs www.example.com --pdf
```

It also takes `--nombre "Business name"`, `--sin-velocidad` (skip speed), `--paginas 0` (inner pages) and `--abrir` (open the report).

## Use it kindly

Audit your own sites, or those of people who asked you to. Each audit opens the front page a few times and several inner pages, like
a visitor in a hurry. Audit many sites on the same host in a row and it may take you for an attack and block your connection. It
happened to me.

Speed is measured on your computer simulating an average phone on 4G, so it varies a little between runs.

## Inside

Plain Node, nothing to build. [Playwright](https://playwright.dev) opens the browser,
[axe-core](https://github.com/dequelabs/axe-core) checks accessibility and [Lighthouse](https://github.com/GoogleChrome/lighthouse)
measures speed. The other checks, the grade and the report are its own. All 120 rules live in
[`motor/reglas.mjs`](motor/reglas.mjs), each with its weight.

`npm test` audits four made-up sites: a good one, two bad ones, and one full of traps to fool it. It takes about a minute.

## License

[MIT](LICENSE). The Cuéllar Design logo isn't covered by it. Fonts are Bricolage Grotesque and Jost, under the
[SIL OFL](app/fuentes). Made by [Cuéllar Design](https://github.com/cuellardesign) with Claude.
