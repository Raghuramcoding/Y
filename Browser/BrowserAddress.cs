using System;
using System.Text.RegularExpressions;

namespace RKBrowser
{
    internal static class BrowserAddress
    {
        private const string RkGateway = "https://raghuramcoding.github.io/Y/";

        internal static string Resolve(string input)
        {
            if (string.IsNullOrWhiteSpace(input))
            {
                throw new ArgumentException("Enter an RK address, website, or search phrase.");
            }

            string value = input.Trim();
            if (value.StartsWith("rk://", StringComparison.OrdinalIgnoreCase))
            {
                Uri rkAddress;
                if (!Uri.TryCreate(value, UriKind.Absolute, out rkAddress) ||
                    !string.Equals(rkAddress.Scheme, "rk", StringComparison.OrdinalIgnoreCase) ||
                    string.IsNullOrWhiteSpace(rkAddress.Host) ||
                    !string.IsNullOrEmpty(rkAddress.UserInfo) ||
                    !string.IsNullOrEmpty(rkAddress.Query) ||
                    !string.IsNullOrEmpty(rkAddress.Fragment))
                {
                    throw new ArgumentException("Use an RK address such as rk://home/ or rk://observatory/quiet-orbit.");
                }

                if (!rkAddress.IsDefaultPort)
                {
                    throw new ArgumentException("RK addresses do not use port numbers.");
                }

                string path = string.IsNullOrEmpty(rkAddress.AbsolutePath) ? "/" : rkAddress.AbsolutePath;
                if (path.Length > 1)
                {
                    path = path.TrimEnd('/');
                }

                string normalizedRkAddress = "rk://" + rkAddress.Host.ToLowerInvariant() + path;
                return RkGateway + "?rk=" + Uri.EscapeDataString(normalizedRkAddress);
            }

            if (value.StartsWith("y://", StringComparison.OrdinalIgnoreCase))
            {
                value = "https://" + value.Substring(4);
            }
            else if (value.StartsWith("www://", StringComparison.OrdinalIgnoreCase))
            {
                value = "https://" + value.Substring(6);
            }
            else if (value.StartsWith("www.", StringComparison.OrdinalIgnoreCase))
            {
                value = "https://" + value;
            }
            else if (value.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
                     value.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                return ValidateWebAddress(value);
            }
            else if (Regex.IsMatch(value, @"^(localhost(:\d+)?|[a-z0-9-]+(\.[a-z0-9-]+)+)(:\d+)?(/.*)?$", RegexOptions.IgnoreCase))
            {
                value = "https://" + value;
            }
            else
            {
                return RkGateway + "?q=" + Uri.EscapeDataString(value);
            }

            return ValidateWebAddress(value);
        }

        internal static string DisplayAddress(string browserUrl)
        {
            Uri uri;
            if (!Uri.TryCreate(browserUrl, UriKind.Absolute, out uri) ||
                !string.Equals(uri.Host, "raghuramcoding.github.io", StringComparison.OrdinalIgnoreCase) ||
                !uri.AbsolutePath.StartsWith("/Y", StringComparison.OrdinalIgnoreCase))
            {
                return browserUrl;
            }

            string rkAddress = GetQueryValue(uri, "rk");
            return string.IsNullOrEmpty(rkAddress) ? browserUrl : rkAddress;
        }

        private static string ValidateWebAddress(string value)
        {
            Uri uri;
            if (!Uri.TryCreate(value, UriKind.Absolute, out uri) ||
                (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps) ||
                string.IsNullOrWhiteSpace(uri.Host) ||
                !string.IsNullOrEmpty(uri.UserInfo))
            {
                throw new ArgumentException("Only public http:// and https:// website addresses are supported.");
            }

            return uri.AbsoluteUri;
        }

        private static string GetQueryValue(Uri uri, string name)
        {
            string query = uri.Query.TrimStart('?');
            foreach (string part in query.Split('&'))
            {
                int separator = part.IndexOf('=');
                string key = separator < 0 ? part : part.Substring(0, separator);
                if (!string.Equals(Uri.UnescapeDataString(key.Replace("+", " ")), name, StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                string value = separator < 0 ? string.Empty : part.Substring(separator + 1);
                return Uri.UnescapeDataString(value.Replace("+", " "));
            }

            return null;
        }
    }
}
