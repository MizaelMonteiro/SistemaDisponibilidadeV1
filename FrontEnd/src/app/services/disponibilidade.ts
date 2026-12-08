export type EstadoDisponibilidade =
  | 'DISPONIVEL'
  | 'INDISPONIVEL'
  | 'NAO_INFORMADO';

export interface Disponibilidade {
  IdDisponibilidade: number;
  IdProfessor: number;
  IdHorario: number;
  Estado: EstadoDisponibilidade;
}