import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Disponibilidade } from './disponibilidade';
import { environment } from '../../environments/environment';

type EstadoDisponibilidade =
  | 'DISPONIVEL'
  | 'INDISPONIVEL'
  | 'NAO_INFORMADO';

interface DisponibilidadeEnvio {
  IdHorario: number;
  Estado: EstadoDisponibilidade;
}

@Injectable({
  providedIn: 'root',
})
export class DisponibilidadeService {
  readonly API = environment.apiUrl;
  readonly #http = inject(HttpClient);

  buscarDisponibilidade() {
    return this.#http.get<Disponibilidade[]>(`${this.API}/disponibilidade`);
  }

  buscarDisponibilidadeProfessor(idProfessor: number) {
    return this.#http.get<Disponibilidade[]>(
      `${this.API}/disponibilidade/professor/${idProfessor}`,
    );
  }

  salvarDisponibilidade(
    horarios: DisponibilidadeEnvio[],
    justificativa: string,
  ) {
    console.log('Horários enviados:', horarios);
    console.log('Justificativa enviada:', justificativa);

    return this.#http.post(`${this.API}/disponibilidade`, {
      horarios,
      justificativa,
    });
  }

  buscarMinhaJustificativa() {
    return this.#http.get<any>(`${this.API}/justificativa`);
  }

  buscarJustificativaProfessor(idProfessor: number) {
    return this.#http.get<any>(
      `${this.API}/justificativa/professor/${idProfessor}`,
    );
  }
}