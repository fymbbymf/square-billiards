using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

[assembly: System.Reflection.AssemblyTitle("框線撞球")]
[assembly: System.Reflection.AssemblyDescription("開啟本機球桌與背景音樂")]

internal static class StartGame
{
    private static string FindBrowser()
    {
        string[] roots = {
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)
        };
        string[] browsers = {
            @"Google\Chrome\Application\chrome.exe",
            @"Microsoft\Edge\Application\msedge.exe"
        };
        foreach (string browser in browsers)
            foreach (string root in roots)
            {
                if (string.IsNullOrEmpty(root)) continue;
                string path = Path.Combine(root, browser);
                if (File.Exists(path)) return path;
            }
        return null;
    }

    [STAThread]
    private static int Main()
    {
        try
        {
            string folder = AppDomain.CurrentDomain.BaseDirectory;
            string page = Path.Combine(folder, "index.html");
            if (!File.Exists(page) || !File.Exists(Path.Combine(folder, "cafe-by-the-cue-ball.m4a")))
                throw new FileNotFoundException("找不到遊戲或音樂。請將啟動程式與 index.html 和音檔放在同一個資料夾。");
            string browser = FindBrowser();
            if (browser == null)
                throw new FileNotFoundException("找不到 Google Chrome 或 Microsoft Edge。");

            // A separate instance keeps the playback option out of the user's
            // normal browser, including when that browser is already running.
            string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "SquareBilliards", Path.GetFileNameWithoutExtension(browser));
            string url = new Uri(page).AbsoluteUri + "?bgm=1";
            Process.Start(new ProcessStartInfo {
                FileName = browser,
                UseShellExecute = false,
                Arguments = "--user-data-dir=\"" + profile + "\" --no-first-run --no-default-browser-check " +
                    "--autoplay-policy=no-user-gesture-required --app=\"" + url + "\""
            });
            return 0;
        }
        catch (Exception ex)
        {
            MessageBox.Show(ex.Message, "框線撞球", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return 1;
        }
    }
}
