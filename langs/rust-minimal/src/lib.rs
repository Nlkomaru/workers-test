//! Bare `no_std` worker core: serializes the response with serde_json and
//! exposes the bytes through two exports. No wasm-bindgen, no workers-rs.
#![no_std]

extern crate alloc;

use alloc::vec::Vec;
use core::alloc::{GlobalAlloc, Layout};
use core::cell::UnsafeCell;
use serde::Serialize;

/// Bump allocator that never frees: each request runs in a fresh call and
/// allocates a few bytes, so reclaiming memory is not worth the code size.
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
            let grow = (end - pages + 65535) / 65536;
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

#[derive(Serialize)]
struct Hello {
    message: &'static str,
}

static mut BODY: Vec<u8> = Vec::new();

/// Serializes the response body and returns a pointer to it; see `body_len`.
#[no_mangle]
pub extern "C" fn handle() -> *const u8 {
    let body = serde_json::to_vec(&Hello { message: "hello world" }).unwrap();
    unsafe {
        BODY = body;
        (*core::ptr::addr_of!(BODY)).as_ptr()
    }
}

/// Length of the body produced by the last `handle` call.
#[no_mangle]
pub extern "C" fn body_len() -> usize {
    unsafe { (*core::ptr::addr_of!(BODY)).len() }
}
