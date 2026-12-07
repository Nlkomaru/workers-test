// Freestanding: no libc. The JSON body is a hand-written string.
static const char BODY[] = "{\"message\":\"hello world\"}";

__attribute__((export_name("body_ptr"))) const char *body_ptr(void) { return BODY; }
__attribute__((export_name("body_len"))) unsigned body_len(void) { return sizeof(BODY) - 1; }
