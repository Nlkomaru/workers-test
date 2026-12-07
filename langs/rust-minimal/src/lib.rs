//! Bare `no_std` worker core: hand-written routing and query parsing,
//! serde_json for JSON, and host imports for entropy and the clock.
//! No wasm-bindgen, no workers-rs.
#![no_std]

extern crate alloc;

use alloc::string::String;
use alloc::vec::Vec;
use core::alloc::{GlobalAlloc, Layout};
use core::cell::UnsafeCell;
use core::fmt::Write;
use serde::Serialize;

/// Bump allocator that never frees. The glue creates a fresh instance per
/// request, so memory never accumulates.
struct Bump(UnsafeCell<usize>);
unsafe impl Sync for Bump {}

unsafe impl GlobalAlloc for Bump {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        extern "C" {
            static __heap_base: u8;
        }
        let next = &mut *self.0.get();
        if *next == 0 {
            *next = &__heap_base as *const u8 as usize;
        }
        let start = (*next + layout.align() - 1) & !(layout.align() - 1);
        let end = start + layout.size();
        let pages = core::arch::wasm32::memory_size(0) * 65536;
        if end > pages {
            let grow = (end - pages).div_ceil(65536);
            if core::arch::wasm32::memory_grow(0, grow) == usize::MAX {
                return core::ptr::null_mut();
            }
        }
        *next = end;
        start as *mut u8
    }
    unsafe fn dealloc(&self, _ptr: *mut u8, _layout: Layout) {}
}

#[global_allocator]
static ALLOC: Bump = Bump(UnsafeCell::new(0));

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

#[link(wasm_import_module = "env")]
extern "C" {
    /// 32 random bits from `crypto.getRandomValues`.
    fn random_u32() -> u32;
    /// Milliseconds since the Unix epoch from `Date.now()`.
    fn now_ms() -> f64;
}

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
struct Error<'a> {
    error: &'a str,
}

/// Response handed back to the glue: status, content type and body.
#[repr(C)]
pub struct Out {
    status: u32,
    ctype_ptr: *const u8,
    ctype_len: usize,
    body_ptr: *const u8,
    body_len: usize,
}

/// Reserves `len` bytes for the glue to write the request URL into.
#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(len);
    let p = v.as_mut_ptr();
    core::mem::forget(v);
    p
}

/// Handles one request. `url` is the path plus query (e.g. `/dice?sides=20`).
#[no_mangle]
pub extern "C" fn handle(ptr: *const u8, len: usize) -> *const Out {
    let url = unsafe { core::str::from_utf8_unchecked(core::slice::from_raw_parts(ptr, len)) };
    let (path, query) = url.split_once('?').unwrap_or((url, ""));
    let (status, ctype, body): (u32, &'static str, Vec<u8>) = match path {
        "/hello" => (200, JSON, json(&Hello { message: "hello world" })),
        "/dice" => match parse_sides(query) {
            Some(sides) => {
                let value = ((unsafe { random_u32() } as u64 * sides as u64) >> 32) as u32 + 1;
                (200, JSON, json(&Dice { sides, value }))
            }
            None => (400, JSON, json(&Error { error: "sides must be an integer in 1..=1000000" })),
        },
        "/time" => (200, TEXT, format_time(unsafe { now_ms() } as i64).into_bytes()),
        _ => (404, TEXT, b"not found".to_vec()),
    };
    let out = alloc::boxed::Box::new(Out {
        status,
        ctype_ptr: ctype.as_ptr(),
        ctype_len: ctype.len(),
        body_ptr: body.as_ptr(),
        body_len: body.len(),
    });
    core::mem::forget(body);
    alloc::boxed::Box::into_raw(out)
}

const JSON: &str = "application/json";
const TEXT: &str = "text/plain; charset=utf-8";

fn json<T: Serialize>(v: &T) -> Vec<u8> {
    serde_json::to_vec(v).unwrap()
}

/// `None` when `sides` is present but not a decimal integer in range.
fn parse_sides(query: &str) -> Option<u32> {
    let Some(raw) = query
        .split('&')
        .find_map(|kv| kv.strip_prefix("sides=").or((kv == "sides").then_some("")))
    else {
        return Some(6);
    };
    if raw.is_empty() || raw.len() > 7 || !raw.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let n: u32 = raw.parse().ok()?;
    (1..=MAX_SIDES).contains(&n).then_some(n)
}

/// Formats epoch milliseconds as `YYYY-MM-DDTHH:MM:SS.sssZ`.
fn format_time(ms: i64) -> String {
    let days = ms.div_euclid(86_400_000);
    let rem = ms.rem_euclid(86_400_000);
    // Civil-from-days (Howard Hinnant's algorithm).
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + (m <= 2) as i64;
    let mut s = String::new();
    let _ = write!(
        s,
        "{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}.{:03}Z",
        rem / 3_600_000,
        rem / 60_000 % 60,
        rem / 1000 % 60,
        rem % 1000
    );
    s
}
