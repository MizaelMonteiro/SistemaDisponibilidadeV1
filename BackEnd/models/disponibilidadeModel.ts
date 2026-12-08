import conexao from "../infraestrutura/conexao.ts";
import type { DisponibilidadeCriacao } from "./disponibilidade.ts";

export class DisponibilidadeModel {

    consultarDisponibilidadeProfessor(idProfessor: number) {

        const sql = `
            SELECT
                d.IdDisponibilidade,
                d.IdProfessor,
                d.IdHorario,
                d.Estado
            FROM disponibilidade d
            WHERE d.IdProfessor = ?;
        `;

        return new Promise((resolve, reject) => {

            conexao.query(
                sql,
                [idProfessor],
                (error, resposta) => {

                    if (error) {
                        console.log("Deu erro ao consultar disponibilidade");
                        reject(error);
                        return;
                    }

                    console.log("Consultar disponibilidade deu certo");
                    resolve(resposta);
                }
            );
        });
    }


    limparDisponibilidadeProfessor(idProfessor: number) {

        const sql = `
            DELETE FROM disponibilidade
            WHERE IdProfessor = ?;
        `;

        return new Promise((resolve, reject) => {

            conexao.query(
                sql,
                [idProfessor],
                (error, resposta) => {

                    if (error) {
                        console.log("Deu erro ao limpar disponibilidade");
                        reject(error);
                        return;
                    }

                    console.log("Limpar disponibilidade deu certo");
                    resolve(resposta);
                }
            );
        });
    }


    cadastrarDisponibilidade(disponibilidade: DisponibilidadeCriacao) {

        const sql = `
            INSERT INTO disponibilidade
                (IdProfessor, IdHorario, Estado)
            VALUES
                (?, ?, ?);
        `;

        return new Promise((resolve, reject) => {

            conexao.query(
                sql,
                [
                    disponibilidade.IdProfessor,
                    disponibilidade.IdHorario,
                    disponibilidade.Estado
                ],
                (error, resposta) => {

                    if (error) {
                        console.log("Deu erro no insert disponibilidade:", error);
                        reject(error);
                        return;
                    }

                    console.log("Cadastrar disponibilidade deu certo");
                    resolve(resposta);
                }
            );
        });
    }


    cadastrarDisponibilidades(
        disponibilidades: DisponibilidadeCriacao[]
    ) {

        if (disponibilidades.length === 0) {
            return Promise.resolve(null);
        }

        const sql = `
            INSERT INTO disponibilidade
                (IdProfessor, IdHorario, Estado)
            VALUES ?;
        `;

        const valores = disponibilidades.map(disponibilidade => [
            disponibilidade.IdProfessor,
            disponibilidade.IdHorario,
            disponibilidade.Estado
        ]);

        return new Promise((resolve, reject) => {

            conexao.query(
                sql,
                [valores],
                (error, resposta) => {

                    if (error) {
                        console.log("Deu erro ao cadastrar disponibilidades", error);
                        reject(error);
                        return;
                    }

                    console.log("Disponibilidades cadastradas com sucesso");
                    resolve(resposta);
                }
            );
        });
    }
}

export default new DisponibilidadeModel();