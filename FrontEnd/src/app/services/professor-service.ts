import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { Professor } from './professor';
import { environment } from '../../environments/environment';

@Injectable({
    providedIn: 'root'
})
export class ProfessorService {

    readonly API =  environment.apiUrl;
    readonly #http = inject(HttpClient);

    buscarProfessor(): Observable<Professor> {
        return this.#http.get<Professor>(
            `${this.API}/professores/buscarIndividual`
        );
    }
    buscarTodosProfessores(): Observable<Professor[]> {
        return this.#http.get<Professor[]>(
            `${this.API}/professores`
        );
    }
}