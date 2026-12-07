package hello;

import dev.gmitch215.bytebox.Bytebox;
import dev.gmitch215.bytebox.Env;
import dev.gmitch215.bytebox.ExecutionCtx;
import dev.gmitch215.bytebox.Request;
import dev.gmitch215.bytebox.Response;
import dev.gmitch215.bytebox.Worker;
import dev.gmitch215.bytebox.js.TSObject;
import dev.gmitch215.bytebox.json.JSON;
import dev.gmitch215.bytebox.json.JSONType;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Random;

public class HelloWorker implements Worker {
    private static final DateTimeFormatter ISO_MILLIS =
            DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC);

    @JSONType
    public record Message(String message) {}

    @JSONType
    public record Dice(int sides, int value) {}

    @JSONType
    public record ErrorBody(String error) {}

    @Override
    public Response fetch(Request request, Env env, ExecutionCtx ctx) {
        if (!"GET".equals(request.getMethod())) {
            return Bytebox.status(404);
        }
        return switch (request.path()) {
            case "/hello" -> Bytebox.json(new Message("hello world"), Message.class);
            case "/dice" -> dice(request.query("sides", "6"));
            case "/time" -> time();
            default -> Bytebox.status(404);
        };
    }

    private static Response dice(String param) {
        int sides;
        try {
            sides = param.chars().allMatch(Character::isDigit) ? Integer.parseInt(param) : 0;
        } catch (NumberFormatException e) {
            sides = 0;
        }
        if (sides < 1 || sides > 1_000_000) {
            var error = new ErrorBody("sides must be an integer in 1..=1000000");
            return Bytebox.json(JSON.stringify(error, ErrorBody.class), 400);
        }
        int value = new Random().nextInt(sides) + 1;
        return Bytebox.json(new Dice(sides, value), Dice.class);
    }

    private static Response time() {
        TSObject headers = TSObject.object();
        headers.set("content-type", TSObject.of("text/plain; charset=utf-8"));
        return Bytebox.response(ISO_MILLIS.format(Instant.now()), 200, headers);
    }
}
