using System;
using System.IO;
using System.Windows.Forms;
using CefSharp;
using CefSharp.WinForms;

namespace RKBrowser
{
    internal static class Program
    {
        [STAThread]
        private static int Main(string[] args)
        {
            string startupAddress = args.Length == 0 ? "rk://home/" : args[0];
            string initialUrl;

            try
            {
                initialUrl = BrowserAddress.Resolve(startupAddress);
            }
            catch (ArgumentException exception)
            {
                MessageBox.Show(exception.Message, "RK Browser", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return 1;
            }

            string applicationData = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "RK Browser");
            string cachePath = Path.Combine(applicationData, "Cache");
            Directory.CreateDirectory(cachePath);

            CefSettings settings = new CefSettings
            {
                BrowserSubprocessPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "CefSharp.BrowserSubprocess.exe"),
                CachePath = cachePath,
                LogSeverity = LogSeverity.Disable
            };

            if (!Cef.Initialize(settings))
            {
                MessageBox.Show(
                    "Chromium could not be initialized. Rebuild or reinstall RK Browser so its runtime files are present.",
                    "RK Browser",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return 1;
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            try
            {
                Application.Run(new BrowserForm(initialUrl, startupAddress));
            }
            finally
            {
                Cef.Shutdown();
            }

            return 0;
        }
    }
}
