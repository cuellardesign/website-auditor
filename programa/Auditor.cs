// Website Auditor.exe: enciende el servidor sin ventana negra, abre la aplicación en su propia ventana
// y, al cerrarla, lo apaga. Lo fabrica «auditor.bat» en cada ordenador con el compilador que ya trae Windows.
using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Website Auditor")]
[assembly: AssemblyProduct("Website Auditor")]
[assembly: AssemblyCompany("Cuéllar Design")]
[assembly: AssemblyVersion("1.0.0.0")]

static class Auditor
{
    static readonly string Casa = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Puerto = Environment.GetEnvironmentVariable("PUERTO") ?? "4868";
    static readonly string Direccion = "http://127.0.0.1:" + Puerto + "/";

    [STAThread]
    static int Main()
    {
        string node = Busca("node.exe", @"%ProgramFiles%\nodejs\node.exe", @"%LocalAppData%\Programs\nodejs\node.exe");
        if (node == null) return Avisa("Falta Node.js. Instálalo desde nodejs.org y vuelve a abrir el auditor.");
        string navegador = Busca(null, @"%ProgramFiles%\Google\Chrome\Application\chrome.exe", @"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe",
            @"%LocalAppData%\Google\Chrome\Application\chrome.exe", @"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe", @"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe");
        if (navegador == null) return Avisa("No encuentro Google Chrome ni Microsoft Edge. El auditor necesita uno de los dos.");
        if (!Directory.Exists(Path.Combine(Casa, "node_modules"))) return Avisa("Falta preparar el auditor. Abre una vez «auditor.bat», que está en esta misma carpeta.");

        Process servidor = null;
        if (!Responde())
        {
            var i = new ProcessStartInfo(node, "servidor.mjs") { WorkingDirectory = Casa, UseShellExecute = false, CreateNoWindow = true };
            i.EnvironmentVariables["SIN_NAVEGADOR"] = "1";
            i.EnvironmentVariables["PUERTO"] = Puerto;
            servidor = Process.Start(i);
            for (int n = 0; n < 150 && !servidor.HasExited && !Responde(); n++) Thread.Sleep(100);
            if (!Responde()) { Apaga(servidor); return Avisa("El auditor no ha podido arrancar.\n\nAbre «auditor.bat» para ver qué dice."); }
        }

        try
        {
            // Con su propia carpeta es una ventana aparte del Chrome de siempre, y se sabe cuándo se cierra.
            var v = Process.Start(new ProcessStartInfo(navegador, "--app=" + Direccion + " --user-data-dir=\"" + Path.Combine(Casa, ".ventana") + "\" --window-size=1440,920 --no-first-run --no-default-browser-check --disable-sync") { UseShellExecute = false });
            v.WaitForExit();
        }
        finally { Apaga(servidor); }
        return 0;
    }

    static string Busca(string enRuta, params string[] sitios)
    {
        foreach (string s in sitios) { string f = Environment.ExpandEnvironmentVariables(s); if (File.Exists(f)) return f; }
        if (enRuta == null) return null;
        foreach (string d in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';'))
            try { string f = Path.Combine(d.Trim('"', ' '), enRuta); if (d.Length > 0 && File.Exists(f)) return f; } catch (ArgumentException) { }
        return null;
    }

    static bool Responde()
    {
        try
        {
            var p = (HttpWebRequest)WebRequest.Create(Direccion + "api/estado");
            p.Timeout = 1500; p.Proxy = null;
            using (var r = p.GetResponse()) using (var l = new StreamReader(r.GetResponseStream())) return l.ReadToEnd().Contains("\"herramientas\"");
        }
        catch (WebException) { return false; }
        catch (IOException) { return false; }
    }

    /** Con todo lo que haya abierto él: a media auditoría hay un Chrome escondido trabajando. */
    static void Apaga(Process p)
    {
        if (p == null || p.HasExited) return;
        try { Process.Start(new ProcessStartInfo("taskkill", "/T /F /PID " + p.Id) { UseShellExecute = false, CreateNoWindow = true }).WaitForExit(5000); } catch (Exception) { }
    }

    static int Avisa(string texto) { MessageBox.Show(texto, "Website Auditor", MessageBoxButtons.OK, MessageBoxIcon.Information); return 1; }
}
