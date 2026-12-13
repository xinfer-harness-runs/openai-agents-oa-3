import { createApp } from "./app.js";
const server = await createApp(
  process.env.TEST_MODE === "1",
  process.env.BUILD_LABEL,
);
server.listen(Number(process.env.PORT ?? 3000));
process.once("SIGTERM", () => {
  setTimeout(() => process.exit(1), 9500).unref();
  void server.shutdown(1000);
});
