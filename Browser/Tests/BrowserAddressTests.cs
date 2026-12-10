using System;
using RKBrowser;

internal static class BrowserAddressTests
{
    private static int Main()
    {
        AssertEqual(
            "https://raghuramcoding.github.io/Y/?rk=rk%3A%2F%2Fhome%2F",
            BrowserAddress.Resolve("rk://home/"),
            "RK home routing");
        AssertEqual(
            "https://raghuramcoding.github.io/Y/?rk=rk%3A%2F%2Fobservatory%2Fquiet-orbit",
            BrowserAddress.Resolve("RK://Observatory/quiet-orbit/"),
            "RK address normalization");
        AssertEqual("https://example.com/", BrowserAddress.Resolve("y://example.com"), "y:// alias");
        AssertEqual("https://example.com/", BrowserAddress.Resolve("www://example.com"), "www:// alias");
        AssertEqual("http://example.com/", BrowserAddress.Resolve("http://example.com"), "HTTP URL");
        AssertEqual(
            "https://raghuramcoding.github.io/Y/?q=space%20observatory",
            BrowserAddress.Resolve("space observatory"),
            "search query");
        AssertEqual(
            "rk://observatory/quiet-orbit",
            BrowserAddress.DisplayAddress("https://raghuramcoding.github.io/Y/quiet-orbit.html?rk=rk%3A%2F%2Fobservatory%2Fquiet-orbit"),
            "RK address display");
        AssertStartsWith(
            "https://raghuramcoding.github.io/Y/?q=",
            BrowserAddress.Resolve("javascript:alert(1)"),
            "unsafe schemes are treated as search text");
        AssertThrows(() => BrowserAddress.Resolve("https://user:password@example.com"), "credentialed URLs are rejected");

        Console.WriteLine("Passed 9 browser address tests.");
        return 0;
    }

    private static void AssertEqual(string expected, string actual, string name)
    {
        if (!string.Equals(expected, actual, StringComparison.Ordinal))
        {
            throw new InvalidOperationException(name + ": expected '" + expected + "', got '" + actual + "'.");
        }
    }

    private static void AssertThrows(Action action, string name)
    {
        try
        {
            action();
        }
        catch (ArgumentException)
        {
            return;
        }

        throw new InvalidOperationException(name + ": expected ArgumentException.");
    }

    private static void AssertStartsWith(string expected, string actual, string name)
    {
        if (!actual.StartsWith(expected, StringComparison.Ordinal))
        {
            throw new InvalidOperationException(name + ": got '" + actual + "'.");
        }
    }
}
