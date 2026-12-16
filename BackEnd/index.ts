import "dotenv/config";
import express from "express";
import cors from "cors";

import usuariorouter from "./Routers/usuarioRoutes.ts";
import loginrouter from "./Routers/loginRoutes.ts";
import horariorouter from "./Routers/horarioRoutes.ts";
import disponibilidadeRouter from "./Routers/disponibilidadeRoutes.ts";
import professorRouter from "./Routers/professorRouters.ts";
import justificaticaRouter from "./Routers/justificativaRoutes.ts";

const app = express();

const PORT = Number(process.env.PORT) || 3000;

const origensPermitidas = [
    "http://localhost:4200",
    process.env.FRONTEND_URL
].filter((origem): origem is string => Boolean(origem));
console.log("Origens permitidas pelo CORS:", origensPermitidas);

app.use(cors({
    origin: origensPermitidas
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/usuarios", usuariorouter);
app.use("/login", loginrouter);
app.use("/horarios", horariorouter);
app.use("/disponibilidade", disponibilidadeRouter);
app.use("/professores", professorRouter);
app.use("/justificativa", justificaticaRouter);

app.listen(PORT, "0.0.0.0", () => {
    console.log(`Backend funcionando na porta ${PORT}!`);
});
setInterval(() => {
    console.log("Backend continua ativo...");
}, 5000);   