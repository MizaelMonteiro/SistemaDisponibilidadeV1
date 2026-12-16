import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { Horario } from '../../services/horario';
import { HorariosService } from '../../services/horario-service';
import { DisponibilidadeService } from '../../services/disponibilidade-service';
import { UsuariosService } from '../../services/usuarios-service';

import { CONFIGURACAO_DISPONIBILIDADE } from '../../configs/disponibilidade';

type EstadoDisponibilidade =
  | 'DISPONIVEL'
  | 'INDISPONIVEL'
  | 'NAO_INFORMADO';

interface Disponibilidade {
  IdHorario: number;
  Estado: EstadoDisponibilidade;
}

interface LinhaHorario {
  hora: string;
  segunda: Horario;
  terca: Horario;
  quarta: Horario;
  quinta: Horario;
  sexta: Horario;
}

@Component({
  imports: [CommonModule],
  selector: 'app-cadastrar-dispo',
  styleUrl: './cadastrar-dispo.scss',
  templateUrl: './cadastrar-dispo.html',
})
export class CadastrarDispo implements OnInit {
  readonly #usuariosService = inject(UsuariosService);
  readonly #horariosService = inject(HorariosService);
  readonly #disponibilidadeService = inject(DisponibilidadeService);
  readonly #router = inject(Router);

  protected horarios = signal<Horario[]>([]);
  protected linhas = signal<LinhaHorario[]>([]);

  // Armazena o estado de cada horário pelo seu ID.
  protected estadosHorarios = signal<Record<number, EstadoDisponibilidade>>({});

  protected mostrarModalJustificativa = signal(false);
  protected justificativa = signal('');
  protected quantidadeTurnosDisponiveis = signal(0);
  protected mensagemErro = signal('');

  ngOnInit(): void {
    this.buscarJustificativa();

    this.#horariosService.obterTodos().subscribe({
      next: (horarios) => {
        this.horarios.set(horarios);
        this.montarGrade();
        this.buscarDisponibilidade();
      },

      error: (erro) => {
        console.error('Erro ao buscar horários:', erro);
      },
    });
  }

  private montarGrade(): void {
    const horarios = [...this.horarios()].sort(
      (a, b) => a.IdHorario - b.IdHorario
    );

    if (horarios.length !== 80) {
      console.error('Quantidade inesperada de horários:', horarios.length);
      this.mensagemErro.set('Não foi possível montar a grade de horários.');
      return;
    }

    const novasLinhas: LinhaHorario[] = [];

    for (let i = 0; i < 16; i++) {
      novasLinhas.push({
        hora: horarios[i].HoraInicio,
        segunda: horarios[i],
        terca: horarios[i + 16],
        quarta: horarios[i + 32],
        quinta: horarios[i + 48],
        sexta: horarios[i + 64],
      });
    }

    this.linhas.set(novasLinhas);
  }

  // Retorna o estado atual de um horário.
  protected obterEstado(idHorario: number): EstadoDisponibilidade {
    return this.estadosHorarios()[idHorario] ?? 'NAO_INFORMADO';
  }

  // Alterna entre os três estados.
  protected alternarEstado(idHorario: number): void {
    const estados = this.estadosHorarios();

    const estadoAtual = this.obterEstado(idHorario);

    let novoEstado: EstadoDisponibilidade;

    switch (estadoAtual) {
      case 'NAO_INFORMADO':
        novoEstado = 'DISPONIVEL';
        break;

      case 'DISPONIVEL':
        novoEstado = 'INDISPONIVEL';
        break;

      case 'INDISPONIVEL':
        novoEstado = 'NAO_INFORMADO';
        break;
    }

    this.estadosHorarios.set({
      ...estados,
      [idHorario]: novoEstado,
    });
  }

  // Altera todos os horários de um turno de um determinado dia.
  protected alterarTurno(
    dia: keyof Pick<LinhaHorario, 'segunda' | 'terca' | 'quarta' | 'quinta' | 'sexta'>,
    inicio: number,
    fim: number,
    estado: EstadoDisponibilidade
  ): void {
    const estados = { ...this.estadosHorarios() };

    const linhas = this.linhas();

    for (let i = inicio; i < fim; i++) {
      const horario = linhas[i][dia];

      estados[horario.IdHorario] = estado;
    }

    this.estadosHorarios.set(estados);
  }

  // Analisa os estados dos horários e contabiliza os turnos.
  private analisarTurnos() {
    const horarios = this.horarios();
    const estados = this.estadosHorarios();

    const turnos = new Map<
      string,
      {
        disponiveis: number;
        indisponiveis: number;
      }
    >();

    for (const horario of horarios) {
      const chave = `${horario.DiaSemana}-${horario.Turno}`;

      if (!turnos.has(chave)) {
        turnos.set(chave, {
          disponiveis: 0,
          indisponiveis: 0,
        });
      }

      const turno = turnos.get(chave)!;

      const estado = estados[horario.IdHorario] ?? 'NAO_INFORMADO';

      if (estado === 'DISPONIVEL') {
        turno.disponiveis++;
      }

      if (estado === 'INDISPONIVEL') {
        turno.indisponiveis++;
      }
    }

    let quantidadeDisponivel = 0;
    let possuiIndisponibilidadeParcial = false;

    for (const turno of turnos.values()) {
      const disponivel =
        turno.disponiveis >=
        CONFIGURACAO_DISPONIBILIDADE.MIN_HORARIOS_POR_TURNO;

      if (disponivel) {
        quantidadeDisponivel++;

        if (turno.indisponiveis > 0) {
          possuiIndisponibilidadeParcial = true;
        }
      }
    }

    return {
      quantidadeDisponivel,
      possuiIndisponibilidadeParcial,
    };
  }

  // Inicializa todos os horários como não informados.
  private inicializarEstados(): void {
    const estados: Record<number, EstadoDisponibilidade> = {};

    for (const horario of this.horarios()) {
      estados[horario.IdHorario] = 'NAO_INFORMADO';
    }

    this.estadosHorarios.set(estados);
  }

  // Consulta os estados já cadastrados.
  private buscarDisponibilidade(): void {
    this.#disponibilidadeService.buscarDisponibilidade().subscribe({
      next: (disponibilidades) => {
        console.log('Disponibilidades recebidas:', disponibilidades);

        this.inicializarEstados();

        const estados = { ...this.estadosHorarios() };

        for (const disponibilidade of disponibilidades) {
          estados[disponibilidade.IdHorario] =
            disponibilidade.Estado ?? 'NAO_INFORMADO';
        }

        this.estadosHorarios.set(estados);
      },

      error: (erro) => {
        console.error('Erro ao buscar disponibilidade:', erro);
      },
    });
  }

  // Prepara todos os 80 horários para envio ao Backend.
  private prepararDisponibilidades(): Disponibilidade[] {
    return this.horarios().map((horario) => ({
      IdHorario: horario.IdHorario,
      Estado: this.obterEstado(horario.IdHorario),
    }));
  }

  protected salvarDisponibilidade(): void {
    this.verificarDisponibilidade();
  }

  get estaLogado() {
    return localStorage.getItem('token') !== null;
  }

  logout() {
    this.#usuariosService.logout();
  }

  // Envia os horários e a justificativa.
  private salvarDados(justificativa: string): void {
    const disponibilidades = this.prepararDisponibilidades();

    this.#disponibilidadeService
      .salvarDisponibilidade(disponibilidades, justificativa)
      .subscribe({
        next: (resposta) => {
          console.log('Disponibilidade salva:', resposta);
          this.#router.navigate(['/minha-disponibilidade']);
        },

        error: (erro) => {
          console.error('Erro ao salvar disponibilidade:', erro);
        },
      });
  }

  // Verifica as regras antes de salvar.
  protected verificarDisponibilidade(): void {
    this.mensagemErro.set('');

    const resultado = this.analisarTurnos();

    this.quantidadeTurnosDisponiveis.set(
      resultado.quantidadeDisponivel
    );

    if (
      resultado.quantidadeDisponivel <
      CONFIGURACAO_DISPONIBILIDADE.MIN_TURNOS_SEMANA
    ) {
      this.mensagemErro.set(
        `Você precisa disponibilizar pelo menos ${CONFIGURACAO_DISPONIBILIDADE.MIN_TURNOS_SEMANA} 
        dos 15 turnos semanais. Atualmente, você disponibilizou ${resultado.quantidadeDisponivel}.`
      );

      return;
    }

    if (resultado.possuiIndisponibilidadeParcial) {
      this.mostrarModalJustificativa.set(true);
      return;
    }

    this.salvarDados('');
  }

  protected confirmarJustificativa(): void {
    const texto = this.justificativa().trim();

    if (!texto) {
      return;
    }

    this.salvarDados(texto);
    this.mostrarModalJustificativa.set(false);
  }

  protected cancelarJustificativa(): void {
    this.mostrarModalJustificativa.set(false);
  }

  private buscarJustificativa(): void {
    this.#disponibilidadeService.buscarMinhaJustificativa().subscribe({
      next: (resposta) => {
        this.justificativa.set(resposta?.Justificativa || '');
      },

      error: (erro) => {
        console.error('Erro ao buscar justificativa:', erro);
      },
    });
  }
  protected limparSelecao(): void {
    this.inicializarEstados();

    console.log('Todos os horários foram definidos como não informados.');
  }
}