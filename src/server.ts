import { createApp } from "./app.js";
createApp(process.env.TEST_MODE === "1", process.env.BUILD_LABEL).listen(
  Number(process.env.PORT ?? 3000),
);
