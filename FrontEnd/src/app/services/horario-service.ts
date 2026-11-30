import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Horario } from './horario';
import { environment } from '../../environments/environment';

@Injectable({
    providedIn: 'root'
})
export class HorariosService {

    readonly API = environment.apiUrl;

    readonly #http = inject(HttpClient);

    obterTodos(): Observable<Horario[]> {
        return this.#http.get<Horario[]>(
            `${this.API}/horarios`
        );
    }
}