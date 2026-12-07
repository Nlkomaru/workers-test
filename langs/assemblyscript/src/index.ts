// AssemblyScript has no standard JSON library, so the body is built by hand.
export function body(): string {
  const message = "hello world";
  return '{"message":"' + message + '"}';
}
