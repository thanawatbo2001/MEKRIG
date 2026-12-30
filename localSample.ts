// Only imported in development or an explicit local-demo build.
// Never glob arbitrary model files, even on a developer machine.
const urls = import.meta.glob<string>("./samples/example.STEP", {
  eager: true,
  query: "?url",
  import: "default",
});
const url = Object.values(urls)[0];
export default url ? { url, name: "example" } : undefined;
