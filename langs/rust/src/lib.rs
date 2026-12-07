use axum::{
    body::Body,
    extract::Query,
    http::{header, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use rand::RngExt;
use serde::{Deserialize, Serialize};
use tower_service::Service;
use worker::{event, Context, Env, HttpRequest};

const MAX_SIDES: u32 = 1_000_000;

#[derive(Serialize)]
struct Hello {
    message: &'static str,
}

#[derive(Deserialize)]
struct DiceQuery {
    sides: Option<String>,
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

fn router() -> Router {
    Router::new()
        .route("/hello", get(hello))
        .route("/dice", get(dice))
        .route("/time", get(time))
        .fallback(|| async { StatusCode::NOT_FOUND })
}

#[event(fetch)]
async fn fetch(req: HttpRequest, _env: Env, _ctx: Context) -> worker::Result<Response<Body>> {
    Ok(router().call(req).await?)
}

async fn hello() -> Json<Hello> {
    Json(Hello { message: "hello world" })
}

async fn dice(Query(q): Query<DiceQuery>) -> Response {
    let sides = match q.sides.as_deref() {
        None => 6,
        Some(v) => match v.parse::<u32>() {
            Ok(n) if (1..=MAX_SIDES).contains(&n) && !v.starts_with('+') => n,
            _ => {
                let error = format!("sides must be an integer in 1..={MAX_SIDES}");
                return (StatusCode::BAD_REQUEST, Json(Error { error })).into_response();
            }
        },
    };
    let value = rand::rng().random_range(1..=sides);
    Json(Dice { sides, value }).into_response()
}

async fn time() -> impl IntoResponse {
    let now = chrono::Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string();
    ([(header::CONTENT_TYPE, "text/plain; charset=utf-8")], now)
}
