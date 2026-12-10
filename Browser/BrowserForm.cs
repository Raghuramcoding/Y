using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;
using CefSharp;
using CefSharp.WinForms;

namespace RKBrowser
{
    internal sealed class BrowserForm : Form
    {
        private readonly TabControl tabs;
        private readonly TextBox addressBox;
        private readonly Button backButton;
        private readonly Button forwardButton;
        private readonly Button reloadButton;
        private readonly Button goButton;
        private readonly Dictionary<TabPage, ChromiumWebBrowser> browsers;

        internal BrowserForm(string initialUrl, string initialAddress)
        {
            browsers = new Dictionary<TabPage, ChromiumWebBrowser>();
            Text = "RK Browser";
            MinimumSize = new Size(800, 560);
            Size = new Size(1280, 820);
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(242, 245, 249);
            KeyPreview = true;

            Panel header = new Panel
            {
                Dock = DockStyle.Top,
                Height = 42,
                BackColor = Color.FromArgb(19, 34, 57),
                Padding = new Padding(14, 0, 10, 0)
            };
            Label brand = new Label
            {
                Dock = DockStyle.Left,
                Width = 150,
                Text = "RK  BROWSER",
                ForeColor = Color.White,
                Font = new Font("Segoe UI", 11, FontStyle.Bold),
                TextAlign = ContentAlignment.MiddleLeft
            };
            Button newTabButton = MakeButton("+  New tab", 94);
            newTabButton.Dock = DockStyle.Right;
            newTabButton.BackColor = Color.FromArgb(39, 62, 92);
            newTabButton.ForeColor = Color.White;
            newTabButton.Click += delegate { CreateTab("rk://home/", "rk://home/"); };
            Button closeTabButton = MakeButton("Close tab", 86);
            closeTabButton.Dock = DockStyle.Right;
            closeTabButton.BackColor = Color.FromArgb(39, 62, 92);
            closeTabButton.ForeColor = Color.White;
            closeTabButton.Click += delegate { CloseSelectedTab(); };
            header.Controls.Add(newTabButton);
            header.Controls.Add(closeTabButton);
            header.Controls.Add(brand);

            Panel navigation = new Panel
            {
                Dock = DockStyle.Top,
                Height = 54,
                BackColor = Color.White,
                Padding = new Padding(10, 8, 10, 8)
            };
            backButton = MakeButton("<", 38);
            backButton.Dock = DockStyle.Left;
            backButton.Enabled = false;
            backButton.Click += delegate { NavigateHistory(true); };
            forwardButton = MakeButton(">", 38);
            forwardButton.Dock = DockStyle.Left;
            forwardButton.Enabled = false;
            forwardButton.Click += delegate { NavigateHistory(false); };
            reloadButton = MakeButton("Reload", 68);
            reloadButton.Dock = DockStyle.Left;
            reloadButton.Click += delegate { ReloadOrStop(); };
            goButton = MakeButton("Go", 56);
            goButton.Dock = DockStyle.Right;
            goButton.Click += delegate { NavigateAddress(); };
            addressBox = new TextBox
            {
                Dock = DockStyle.Fill,
                BorderStyle = BorderStyle.FixedSingle,
                Font = new Font("Segoe UI", 11),
                Margin = new Padding(8, 2, 8, 2)
            };
            addressBox.KeyDown += AddressBox_KeyDown;
            navigation.Controls.Add(addressBox);
            navigation.Controls.Add(goButton);
            navigation.Controls.Add(reloadButton);
            navigation.Controls.Add(forwardButton);
            navigation.Controls.Add(backButton);

            tabs = new TabControl
            {
                Dock = DockStyle.Fill,
                Padding = new Point(14, 5),
                Font = new Font("Segoe UI", 9),
                BackColor = Color.White
            };
            tabs.SelectedIndexChanged += delegate { UpdateAddressBar(); };
            Controls.Add(tabs);
            Controls.Add(navigation);
            Controls.Add(header);

            FormClosing += BrowserForm_FormClosing;
            CreateTab(initialUrl, initialAddress);
        }

        protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
        {
            if (keyData == (Keys.Control | Keys.L))
            {
                addressBox.Focus();
                addressBox.SelectAll();
                return true;
            }

            if (keyData == (Keys.Control | Keys.T))
            {
                CreateTab("rk://home/", "rk://home/");
                return true;
            }

            if (keyData == (Keys.Control | Keys.W) && tabs.TabPages.Count > 0)
            {
                CloseSelectedTab();
                return true;
            }

            if (keyData == (Keys.Alt | Keys.Left))
            {
                NavigateHistory(true);
                return true;
            }

            if (keyData == (Keys.Alt | Keys.Right))
            {
                NavigateHistory(false);
                return true;
            }

            return base.ProcessCmdKey(ref msg, keyData);
        }

        private static Button MakeButton(string text, int width)
        {
            return new Button
            {
                Text = text,
                Width = width,
                Height = 34,
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(235, 240, 247),
                ForeColor = Color.FromArgb(24, 42, 68),
                Font = new Font("Segoe UI", 9, FontStyle.Bold),
                Margin = new Padding(3),
                UseVisualStyleBackColor = false
            };
        }

        private void CreateTab(string initialUrl, string displayAddress)
        {
            TabPage page = new TabPage("New tab")
            {
                BackColor = Color.White,
                Tag = displayAddress
            };
            ChromiumWebBrowser browser = new ChromiumWebBrowser(initialUrl)
            {
                Dock = DockStyle.Fill
            };
            browser.AddressChanged += Browser_AddressChanged;
            browser.TitleChanged += Browser_TitleChanged;
            browser.LoadingStateChanged += Browser_LoadingStateChanged;
            page.Controls.Add(browser);
            tabs.TabPages.Add(page);
            browsers.Add(page, browser);
            tabs.SelectedTab = page;
            addressBox.Text = displayAddress;
            addressBox.SelectAll();
            addressBox.Focus();
        }

        private void CloseSelectedTab()
        {
            TabPage page = tabs.SelectedTab;
            if (page == null)
            {
                return;
            }

            if (tabs.TabPages.Count == 1)
            {
                Close();
                return;
            }

            ChromiumWebBrowser browser;
            if (browsers.TryGetValue(page, out browser))
            {
                browsers.Remove(page);
                page.Controls.Remove(browser);
                browser.Dispose();
            }

            tabs.TabPages.Remove(page);
            page.Dispose();
        }

        private void NavigateAddress()
        {
            try
            {
                string address = addressBox.Text;
                string target = BrowserAddress.Resolve(address);
                ChromiumWebBrowser browser = GetSelectedBrowser();
                if (browser == null)
                {
                    CreateTab(target, address.Trim());
                    return;
                }

                browser.Load(target);
            }
            catch (ArgumentException exception)
            {
                MessageBox.Show(exception.Message, "RK Browser", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                addressBox.Focus();
                addressBox.SelectAll();
            }
        }

        private void NavigateHistory(bool backwards)
        {
            ChromiumWebBrowser browser = GetSelectedBrowser();
            if (browser == null)
            {
                return;
            }

            if (backwards && browser.CanGoBack)
            {
                browser.Back();
            }
            else if (!backwards && browser.CanGoForward)
            {
                browser.Forward();
            }
        }

        private void ReloadOrStop()
        {
            ChromiumWebBrowser browser = GetSelectedBrowser();
            if (browser == null)
            {
                return;
            }

            if (browser.IsLoading)
            {
                browser.Stop();
            }
            else
            {
                browser.Reload();
            }
        }

        private ChromiumWebBrowser GetSelectedBrowser()
        {
            ChromiumWebBrowser browser;
            return tabs.SelectedTab != null && browsers.TryGetValue(tabs.SelectedTab, out browser)
                ? browser
                : null;
        }

        private void UpdateAddressBar()
        {
            ChromiumWebBrowser browser = GetSelectedBrowser();
            if (browser != null)
            {
                addressBox.Text = BrowserAddress.DisplayAddress(browser.Address);
                backButton.Enabled = browser.CanGoBack;
                forwardButton.Enabled = browser.CanGoForward;
                reloadButton.Text = browser.IsLoading ? "Stop" : "Reload";
            }
        }

        private void Browser_AddressChanged(object sender, AddressChangedEventArgs e)
        {
            RunOnUiThread(delegate
            {
                ChromiumWebBrowser browser = sender as ChromiumWebBrowser;
                TabPage page = FindPage(browser);
                if (page == null)
                {
                    return;
                }

                string displayAddress = BrowserAddress.DisplayAddress(e.Address);
                page.Tag = displayAddress;
                if (tabs.SelectedTab == page)
                {
                    addressBox.Text = displayAddress;
                }
            });
        }

        private void Browser_TitleChanged(object sender, TitleChangedEventArgs e)
        {
            RunOnUiThread(delegate
            {
                TabPage page = FindPage(sender as ChromiumWebBrowser);
                if (page != null)
                {
                    string title = string.IsNullOrWhiteSpace(e.Title) ? "New tab" : e.Title;
                    page.Text = title.Length > 24 ? title.Substring(0, 21) + "..." : title;
                }
            });
        }

        private void Browser_LoadingStateChanged(object sender, LoadingStateChangedEventArgs e)
        {
            RunOnUiThread(delegate
            {
                ChromiumWebBrowser browser = sender as ChromiumWebBrowser;
                if (browser == GetSelectedBrowser())
                {
                    backButton.Enabled = e.CanGoBack;
                    forwardButton.Enabled = e.CanGoForward;
                    reloadButton.Text = e.IsLoading ? "Stop" : "Reload";
                }
            });
        }

        private TabPage FindPage(ChromiumWebBrowser browser)
        {
            if (browser == null)
            {
                return null;
            }

            foreach (KeyValuePair<TabPage, ChromiumWebBrowser> entry in browsers)
            {
                if (entry.Value == browser)
                {
                    return entry.Key;
                }
            }

            return null;
        }

        private void RunOnUiThread(Action action)
        {
            if (!IsDisposed && IsHandleCreated)
            {
                BeginInvoke(action);
            }
        }

        private void AddressBox_KeyDown(object sender, KeyEventArgs e)
        {
            if (e.KeyCode == Keys.Enter)
            {
                e.SuppressKeyPress = true;
                NavigateAddress();
            }
        }

        private void BrowserForm_FormClosing(object sender, FormClosingEventArgs e)
        {
            foreach (ChromiumWebBrowser browser in browsers.Values)
            {
                browser.Dispose();
            }

            browsers.Clear();
        }
    }
}
