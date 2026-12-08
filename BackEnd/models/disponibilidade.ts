export type EstadoDisponibilidade =
    | "DISPONIVEL"
    | "INDISPONIVEL"
    | "NAO_INFORMADO";


export interface DisponibilidadeCriacao {
    IdProfessor: number;
    IdHorario: number;
    Estado: EstadoDisponibilidade;
}


export const CONFIGURACAO_DISPONIBILIDADE = {
    MIN_TURNOS_SEMANA: 8,
    MIN_HORARIOS_POR_TURNO: 1,
};