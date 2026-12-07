use rand::RngExt;
use serde::Serialize;
use worker::*;

const MAX_SIDES: u32 = 1_000_000;

#[derive(Serialize)]
struct Hello {
    message: &'static str,
}

#[derive(Serialize)]
struct Dice {
    sides: u32,
    value: u32,
}

#[derive(Serialize)]
struct Error {
    error: String,
}

#[event(fetch)]
async fn fetch(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    Router::new()
        .get("/hello", |_, _| Response::from_json(&Hello { message: "hello world" }))
        .get("/dice", |req, _| dice(&req))
        .get("/time", |_, _| {
            let now = chrono::Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string();
            let mut res = Response::ok(now)?;
            res.headers_mut().set("content-type", "text/plain; charset=utf-8")?;
            Ok(res)
        })
        .run(req, env)
        .await
}

fn dice(req: &Request) -> Result<Response> {
    let url = req.url()?;
    let sides = match url.query_pairs().find(|(k, _)| k == "sides") {
        None => 6,
        Some((_, v)) => match v.parse::<u32>() {
            Ok(n) if (1..=MAX_SIDES).contains(&n) && !v.starts_with('+') => n,
            _ => {
                return Ok(Response::from_json(&Error {
                    error: format!("sides must be an integer in 1..={MAX_SIDES}"),
                })?
                .with_status(400))
            }
        },
    };
    let value = rand::rng().random_range(1..=sides);
    Response::from_json(&Dice { sides, value })
}
