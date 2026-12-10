using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

namespace RKBrowserInstaller
{
    internal static class Installer
    {
        [STAThread]
        private static int Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string temporaryPath = Path.Combine(
                Path.GetTempPath(),
                "RKBrowser-Install-" + Guid.NewGuid().ToString("N"));
            string archivePath = Path.Combine(temporaryPath, "RKBrowser-Portable.zip");
            string setupPath = Path.Combine(temporaryPath, "Setup-RKBrowser.ps1");

            try
            {
                Directory.CreateDirectory(temporaryPath);
                CopyResource("RKBrowserPortable", archivePath);
                CopyResource("RKBrowserSetup", setupPath);

                string windowsPath = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
                string powershellPath = Path.Combine(
                    windowsPath,
                    "System32\\WindowsPowerShell\\v1.0\\powershell.exe");
                ProcessStartInfo startInfo = new ProcessStartInfo
                {
                    FileName = powershellPath,
                    Arguments = "-NoProfile -ExecutionPolicy Bypass -File \"" + setupPath + "\"",
                    CreateNoWindow = true,
                    UseShellExecute = false,
                    RedirectStandardError = true,
                    RedirectStandardOutput = true
                };

                using (Process process = Process.Start(startInfo))
                {
                    string standardOutput = process.StandardOutput.ReadToEnd();
                    string standardError = process.StandardError.ReadToEnd();
                    process.WaitForExit();
                    if (process.ExitCode != 0)
                    {
                        throw new InvalidOperationException(
                            "PowerShell setup returned exit code " + process.ExitCode + ". " +
                            standardError + standardOutput);
                    }
                }

                MessageBox.Show(
                    "RK Browser was installed for your Windows user. Find it in the Start menu.",
                    "RK Browser Setup",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information);
                return 0;
            }
            catch (Exception exception)
            {
                MessageBox.Show(
                    "RK Browser could not be installed.\r\n\r\n" + exception.Message,
                    "RK Browser Setup",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return 1;
            }
            finally
            {
                if (Directory.Exists(temporaryPath))
                {
                    Directory.Delete(temporaryPath, true);
                }
            }
        }

        private static void CopyResource(string resourceName, string destinationPath)
        {
            using (Stream input = Assembly.GetExecutingAssembly().GetManifestResourceStream(resourceName))
            {
                if (input == null)
                {
                    throw new InvalidOperationException("The installer is missing resource " + resourceName + ".");
                }

                using (FileStream output = File.Create(destinationPath))
                {
                    input.CopyTo(output);
                }
            }
        }
    }
}
