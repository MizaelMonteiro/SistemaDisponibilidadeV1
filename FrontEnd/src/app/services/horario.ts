export interface Horario {
    IdHorario: number;
    DiaSemana: string;
    HoraInicio: string;
    Turno: 'MANHA' | 'TARDE' | 'NOITE';
}