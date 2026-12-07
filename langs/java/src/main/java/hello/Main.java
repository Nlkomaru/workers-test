package hello;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Random;
import org.teavm.jso.JSExport;

public final class Main {
    private static final String JSON = "application/json";

    private Main() {}

    public static void main(String[] args) {}

    /**
     * Handles one request. Returns "status\ncontent-type\nbody" for the JS glue to unpack.
     */
    @JSExport
    public static String handle(String method, String url) {
        URI uri = URI.create(url);
        if (!"GET".equals(method)) {
            return response(404, "text/plain", "not found");
        }
        switch (uri.getPath()) {
            case "/hello":
                return response(200, JSON, "{\"message\":" + jsonString("hello world") + "}");
            case "/dice":
                return dice(queryParam(uri.getRawQuery(), "sides"));
            case "/time":
                return response(200, "text/plain; charset=utf-8", now());
            default:
                return response(404, "text/plain", "not found");
        }
    }

    private static String dice(String sidesParam) {
        int sides = 6;
        if (sidesParam != null) {
            try {
                sides = Integer.parseInt(sidesParam);
            } catch (NumberFormatException e) {
                sides = 0;
            }
            if (sides < 1 || sides > 1_000_000 || !isDigits(sidesParam)) {
                return response(400, JSON,
                        "{\"error\":" + jsonString("sides must be an integer in 1..=1000000") + "}");
            }
        }
        // java.util.Random seeds from Math.random(), which TeaVM imports from the host.
        int value = new Random().nextInt(sides) + 1;
        return response(200, JSON, "{\"sides\":" + sides + ",\"value\":" + value + "}");
    }

    private static boolean isDigits(String s) {
        for (int i = 0; i < s.length(); i++) {
            if (s.charAt(i) < '0' || s.charAt(i) > '9') {
                return false;
            }
        }
        return true;
    }

    // TeaVM's classlib has no java.time, and SimpleDateFormat pulls in ~400 KB of
    // time-zone/locale code, so format the UTC timestamp by hand (civil-from-days).
    private static String now() {
        long ms = System.currentTimeMillis();
        long days = Math.floorDiv(ms, 86_400_000L);
        long msOfDay = Math.floorMod(ms, 86_400_000L);
        long z = days + 719_468;
        long era = Math.floorDiv(z, 146_097);
        long doe = z - era * 146_097;
        long yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
        long doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        long mp = (5 * doy + 2) / 153;
        long day = doy - (153 * mp + 2) / 5 + 1;
        long month = mp < 10 ? mp + 3 : mp - 9;
        long year = yoe + era * 400 + (month <= 2 ? 1 : 0);
        StringBuilder sb = new StringBuilder(24);
        pad(sb, year, 4).append('-');
        pad(sb, month, 2).append('-');
        pad(sb, day, 2).append('T');
        pad(sb, msOfDay / 3_600_000, 2).append(':');
        pad(sb, msOfDay / 60_000 % 60, 2).append(':');
        pad(sb, msOfDay / 1000 % 60, 2).append('.');
        pad(sb, msOfDay % 1000, 3).append('Z');
        return sb.toString();
    }

    private static StringBuilder pad(StringBuilder sb, long v, int width) {
        String s = Long.toString(v);
        for (int i = s.length(); i < width; i++) {
            sb.append('0');
        }
        return sb.append(s);
    }

    private static String queryParam(String rawQuery, String name) {
        if (rawQuery == null) {
            return null;
        }
        for (String pair : rawQuery.split("&")) {
            int eq = pair.indexOf('=');
            String key = eq < 0 ? pair : pair.substring(0, eq);
            if (URLDecoder.decode(key, StandardCharsets.UTF_8).equals(name)) {
                return eq < 0 ? "" : URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8);
            }
        }
        return null;
    }

    // The JDK has no JSON library; this is a minimal hand-written string encoder.
    private static String jsonString(String s) {
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') {
                sb.append('\\').append(c);
            } else if (c < 0x20) {
                sb.append("\\u00").append(Character.forDigit(c >> 4, 16)).append(Character.forDigit(c & 15, 16));
            } else {
                sb.append(c);
            }
        }
        return sb.append('"').toString();
    }

    private static String response(int status, String contentType, String body) {
        return status + "\n" + contentType + "\n" + body;
    }
}
