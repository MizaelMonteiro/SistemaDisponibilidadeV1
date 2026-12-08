import disponibilidadeModel from "../models/disponibilidadeModel.ts";
import professorModel from "../models/professorModel.ts";
import justificativaDisponibilidadeModel from "../models/justificativaDisponibilidadeModel.ts";
import horarioModel from "../models/horarioModel.ts";
import {
  CONFIGURACAO_DISPONIBILIDADE,
  type EstadoDisponibilidade,
  type DisponibilidadeCriacao,
} from "../models/disponibilidade.ts";

import type { Request, Response } from "express";

export class DisponibilidadeController {
  consultarDisponibilidade(idUsuario: number) {
    return professorModel
      .buscarIdProfessorPorUsuario(idUsuario)
      .then((resultado: any) => {
        if (resultado.length === 0) {
          throw new Error("Professor não encontrado para este usuário");
        }

        const idProfessor = resultado[0].IdProfessor;

        return disponibilidadeModel.consultarDisponibilidadeProfessor(
          idProfessor,
        );
      });
  }

  async consultarDisponibilidadeProfessor(req: Request, res: Response) {
    try {
      const idProfessor = Number(req.params.idProfessor);

      if (!Number.isInteger(idProfessor) || idProfessor <= 0) {
        return res.status(400).json({
          mensagem: "ID do professor inválido.",
        });
      }

      const disponibilidade =
        await disponibilidadeModel.consultarDisponibilidadeProfessor(
          idProfessor,
        );

      return res.status(200).json(disponibilidade);
    } catch (error) {
      console.error("Erro ao consultar disponibilidade do professor:", error);

      return res.status(500).json({
        mensagem: "Erro ao consultar disponibilidade do professor.",
      });
    }
  }

  // Método responsável por receber a requisição HTTP
  async salvarDisponibilidadeProfessor(req: Request, res: Response) {
    try {
      const usuario: any = req.usuario;

      const idUsuario = Number(usuario?.idUsuario);

      const { horarios, justificativa } = req.body;

      // Verifica se o usuário está autenticado.
      if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
        return res.status(401).json({
          mensagem: "Usuário não autenticado.",
        });
      }

      // Verifica se a lista de horários foi enviada corretamente.
      if (!Array.isArray(horarios)) {
        return res.status(400).json({
          mensagem: "Lista de horários inválida.",
        });
      }

      // Verifica se a justificativa é uma string.
      if (typeof justificativa !== "string") {
        return res.status(400).json({
          mensagem: "Justificativa inválida.",
        });
      }

      const textoJustificativa = justificativa.trim();

      const estadosPermitidos: EstadoDisponibilidade[] = [
        "DISPONIVEL",
        "INDISPONIVEL",
        "NAO_INFORMADO",
      ];

      // Verifica a estrutura e os estados enviados.
      for (const horario of horarios) {
        if (!Number.isInteger(horario?.IdHorario) || horario.IdHorario <= 0) {
          return res.status(400).json({
            mensagem: "Existem horários com identificadores inválidos.",
          });
        }

        if (!estadosPermitidos.includes(horario.Estado)) {
          return res.status(400).json({
            mensagem: "Existem horários com estados inválidos.",
          });
        }
      }

      // Impede o envio de horários duplicados.
      const idsHorarios = horarios.map((horario: any) => horario.IdHorario);

      const idsUnicos = new Set(idsHorarios);

      if (idsUnicos.size !== horarios.length) {
        return res.status(400).json({
          mensagem: "Existem horários duplicados na lista.",
        });
      }

      // Consulta todos os horários cadastrados no banco.
      const todosHorarios: any = await horarioModel.listar();

      // Verifica se todos os horários cadastrados foram enviados.
      if (horarios.length !== todosHorarios.length) {
        return res.status(400).json({
          mensagem: "A lista deve conter todos os horários cadastrados.",
        });
      }

      // Relaciona cada ID ao estado recebido.
      const estadosPorHorario = new Map<number, EstadoDisponibilidade>();

      for (const horario of horarios) {
        estadosPorHorario.set(horario.IdHorario, horario.Estado);
      }

      // Estrutura para contabilizar os estados de cada turno.
      const turnos = new Map<
        string,
        {
          total: number;
          disponiveis: number;
          indisponiveis: number;
        }
      >();

      const idsValidos = new Set<number>();

      for (const horario of todosHorarios) {
        const idHorario = Number(horario.IdHorario);

        idsValidos.add(idHorario);

        const chave = `${horario.DiaSemana}-${horario.Turno}`;

        if (!turnos.has(chave)) {
          turnos.set(chave, {
            total: 0,
            disponiveis: 0,
            indisponiveis: 0,
          });
        }

        const turno = turnos.get(chave)!;

        turno.total++;

        const estado = estadosPorHorario.get(idHorario);

        if (estado === "DISPONIVEL") {
          turno.disponiveis++;
        }

        if (estado === "INDISPONIVEL") {
          turno.indisponiveis++;
        }
      }

      // Verifica se todos os IDs enviados existem no banco.
      if (!idsHorarios.every((id: number) => idsValidos.has(id))) {
        return res.status(400).json({
          mensagem: "A lista contém horários que não existem.",
        });
      }

      // Verifica se existem os 15 turnos esperados.
      if (turnos.size !== 15) {
        console.error("Quantidade inesperada de turnos:", turnos.size);

        return res.status(500).json({
          mensagem: "Não foi possível validar a estrutura dos turnos.",
        });
      }

      let quantidadeTurnosDisponiveis = 0;
      let possuiIndisponibilidadeParcial = false;

      // Analisa os estados dos horários em cada turno.
      for (const turno of turnos.values()) {
        const disponivel =
          turno.disponiveis >=
          CONFIGURACAO_DISPONIBILIDADE.MIN_HORARIOS_POR_TURNO;

        if (disponivel) {
          quantidadeTurnosDisponiveis++;

          // Verifica se existe algum horário indisponível
          // dentro de um turno que possui horários disponíveis.
          if (turno.indisponiveis > 0) {
            possuiIndisponibilidadeParcial = true;
          }
        }
      }

      // Verifica o mínimo de turnos disponíveis.
      if (
        quantidadeTurnosDisponiveis <
        CONFIGURACAO_DISPONIBILIDADE.MIN_TURNOS_SEMANA
      ) {
        return res.status(400).json({
          mensagem: `Você precisa disponibilizar pelo menos ${CONFIGURACAO_DISPONIBILIDADE.MIN_TURNOS_SEMANA} dos 15 turnos semanais. Atualmente, você disponibilizou ${quantidadeTurnosDisponiveis}.`,
        });
      }

      // Exige justificativa quando houver indisponibilidade
      // dentro de algum turno considerado disponível.
      if (possuiIndisponibilidadeParcial && textoJustificativa === "") {
        return res.status(400).json({
          mensagem:
            "Informe uma justificativa para os horários indisponíveis dentro dos turnos selecionados.",
        });
      }

      // Salva os dados após todas as validações.
      const resultado = await this.salvarDisponibilidade(
        idUsuario,
        horarios,
        textoJustificativa,
      );

      return res.status(200).json(resultado);
    } catch (error) {
      console.error("Erro ao salvar disponibilidade:", error);

      return res.status(500).json({
        mensagem: "Erro ao salvar disponibilidade.",
      });
    }
  }

  // Método responsável pelas operações no banco de dados
  salvarDisponibilidade(
    idUsuario: number,
    horarios: {
      IdHorario: number;
      Estado: EstadoDisponibilidade;
    }[],
    justificativa: string,
  ) {
    return professorModel
      .buscarIdProfessorPorUsuario(idUsuario)
      .then(async (resultado: any) => {
        if (resultado.length === 0) {
          throw new Error("Professor não encontrado para este usuário");
        }

        const idProfessor = resultado[0].IdProfessor;

        // Prepara os registros com o ID do professor.
        const disponibilidades: DisponibilidadeCriacao[] = horarios.map(
          (horario) => ({
            IdProfessor: idProfessor,
            IdHorario: horario.IdHorario,
            Estado: horario.Estado,
          }),
        );

        // Remove os registros anteriores.
        await disponibilidadeModel.limparDisponibilidadeProfessor(idProfessor);

        // Cadastra os novos registros com seus respectivos estados.
        await disponibilidadeModel.cadastrarDisponibilidades(disponibilidades);

        // Salva ou atualiza a justificativa.
        if (justificativa !== "") {
          await justificativaDisponibilidadeModel.salvar(
            idProfessor,
            justificativa,
          );
        } else {
          // Remove a justificativa anterior, caso exista.
          await justificativaDisponibilidadeModel.remover(idProfessor);
        }

        return {
          mensagem: "Disponibilidade salva com sucesso.",
        };
      });
  }

  async consultarMinhaJustificativa(req: Request, res: Response) {
    try {
      console.log("Usuário recebido pelo controller:", req.usuario);

      const usuario: any = req.usuario;
      const idUsuario = Number(usuario?.idUsuario);

      console.log("ID do usuário:", idUsuario);

      if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
        return res.status(401).json({
          mensagem: "Usuário não autenticado.",
        });
      }

      const resultado: any =
        await professorModel.buscarIdProfessorPorUsuario(idUsuario);

      console.log("Resultado da busca do professor:", resultado);

      if (!resultado || resultado.length === 0) {
        return res.status(404).json({
          mensagem: "Professor não encontrado.",
        });
      }

      const idProfessor = Number(resultado[0].IdProfessor);

      console.log("ID do professor:", idProfessor);

      if (!Number.isInteger(idProfessor) || idProfessor <= 0) {
        throw new Error("ID do professor inválido.");
      }

      const justificativa: any =
        await justificativaDisponibilidadeModel.consultar(idProfessor);

      if (!justificativa || justificativa.length === 0) {
        return res.status(200).json(null);
      }

      return res.status(200).json(justificativa[0]);
    } catch (error) {
      console.error("Erro ao consultar justificativa:", error);

      return res.status(500).json({
        mensagem: "Erro ao consultar justificativa.",
      });
    }
  }

  async consultarJustificativaProfessor(req: Request, res: Response) {
    try {
      const idProfessor = Number(req.params.idProfessor);

      // Verifica se o identificador recebido é válido.
      if (!Number.isInteger(idProfessor) || idProfessor <= 0) {
        return res.status(400).json({
          mensagem: "ID do professor inválido.",
        });
      }

      // Consulta a justificativa pelo ID do professor.
      const justificativa: any =
        await justificativaDisponibilidadeModel.consultar(idProfessor);

      // Caso o professor não tenha justificativa cadastrada.
      if (!justificativa || justificativa.length === 0) {
        return res.status(200).json(null);
      }

      return res.status(200).json(justificativa[0]);
    } catch (error) {
      console.error("Erro ao consultar justificativa do professor:", error);

      return res.status(500).json({
        mensagem: "Erro ao consultar justificativa do professor.",
      });
    }
  }
}

export default new DisponibilidadeController();
