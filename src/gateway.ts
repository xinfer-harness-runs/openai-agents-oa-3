import { proxy } from "./proxy.js";
const gateway = proxy();
void gateway.poll();
gateway.server.listen(Number(process.env.PORT ?? 8080));
