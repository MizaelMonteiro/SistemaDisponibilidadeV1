import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';

import { ProfessorService } from '../../services/professor-service';
import { DisponibilidadeService } from '../../services/disponibilidade-service';

import type { Professor } from '../../services/professor';
import type { EstadoDisponibilidade } from '../../services/disponibilidade';

import { CONFIGURACAO_DISPONIBILIDADE } from '../../configs/disponibilidade';

import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';

@Component({
  selector: 'app-visualizar-disponibilidade-professor',
  imports: [CommonModule],
  templateUrl: './visualizar-disponibilidade-professor.html',
  styleUrl: './visualizar-disponibilidade-professor.scss',
})
export class VisualizarDisponibilidadeProfessor implements OnInit {
  readonly #route = inject(ActivatedRoute);
  readonly #router = inject(Router);
  readonly #professorService = inject(ProfessorService);
  readonly #disponibilidadeService = inject(DisponibilidadeService);

  readonly quantidadeTurnosDisponiveis = signal(0);

  professor = signal<Professor | null>(null);

  estadosHorarios = signal<Record<number, EstadoDisponibilidade>>({});

  carregando = signal(true);
  mensagemErro = signal('');

  justificativa = signal('');
  mostrarJustificativa = signal(false);

  readonly diasSemana = [
    'Segunda-feira',
    'Terça-feira',
    'Quarta-feira',
    'Quinta-feira',
    'Sexta-feira',
  ];

  readonly horarios = [
    '07:00',
    '07:45',
    '08:50',
    '09:35',
    '10:30',
    '11:15',
    '13:00',
    '13:45',
    '14:50',
    '15:35',
    '16:30',
    '17:15',
    '19:00',
    '19:45',
    '20:40',
    '21:25',
  ].map((hora, index) => ({
    id: index + 1,
    hora,
  }));

  ngOnInit(): void {
    const idProfessor = Number(this.#route.snapshot.paramMap.get('idProfessor'));

    if (!Number.isInteger(idProfessor) || idProfessor <= 0) {
      this.mensagemErro.set('O identificador do professor é inválido.');
      this.carregando.set(false);
      return;
    }
    forkJoin({
      professores: this.#professorService.buscarTodosProfessores(),
      disponibilidade: this.#disponibilidadeService.buscarDisponibilidadeProfessor(idProfessor),
      justificativa: this.#disponibilidadeService.buscarJustificativaProfessor(idProfessor),
    }).subscribe({
      next: ({ professores, disponibilidade, justificativa }) => {
        const professorEncontrado = professores.find(
          (professor) => professor.IdProfessor === idProfessor,
        );

        if (!professorEncontrado) {
          this.mensagemErro.set('Professor não encontrado.');
          this.carregando.set(false);
          return;
        }

        this.professor.set(professorEncontrado);
        this.justificativa.set(justificativa?.Justificativa || '');

        const estados: Record<number, EstadoDisponibilidade> = {};

        for (const item of disponibilidade) {
          estados[item.IdHorario] = item.Estado;
        }
        this.estadosHorarios.set(estados);
        this.calcularTurnosDisponiveis();
        this.carregando.set(false);
      },
      //tratamento de erro 
      error: (erro) => {
        console.error('Erro ao consultar disponibilidade do professor:', erro);
        this.mensagemErro.set('Não foi possível carregar a disponibilidade deste professor.');
        this.carregando.set(false);
      },
    });
  }

  obterEstado(idHorario: number): EstadoDisponibilidade {
    return this.estadosHorarios()[idHorario] ?? 'NAO_INFORMADO';
  }

  obterIdHorario(diaIndex: number, horarioIndex: number): number {
    return diaIndex * 16 + horarioIndex + 1;
  }

  horarioDisponivel(idHorario: number): boolean {
    return this.obterEstado(idHorario) === 'DISPONIVEL';
  }

  voltarParaProfessores(): void {
    this.#router.navigate(['/professores']);
  }

  exportarPDF(): void {
    const professor = this.professor();
    console.log('Professor:', professor);

    if (!professor) {
      return;
    }

    const documento = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    documento.setFontSize(18);
    documento.text('Disponibilidade do Professor', 8, 12);

    documento.setFontSize(12);
    documento.text(`Professor: ${professor.Nome} / Email: ${professor.Email}`, 8, 20);


    const cabecalho = [['Horário', ...this.diasSemana]];

    const obterTextoEstado = (idHorario: number): string => {
      switch (this.obterEstado(idHorario)) {
        case 'DISPONIVEL':
          return 'Disponível';

        case 'INDISPONIVEL':
          return 'Indisponível';

        default:
          return 'Não informado';
      }
    };

    const linhas: (string | { content: string; colSpan?: number; styles?: object })[][] = [];

    this.horarios.forEach((horario, horarioIndex) => {
      // Insere a divisão antes do primeiro horário de cada turno
      if (horarioIndex === 0) {
        linhas.push([
          {
            content: 'MANHÃ',
            colSpan: 6,
            styles: {
              fillColor: [255, 255, 255],
              textColor: 0,
              fontStyle: 'bold',
              halign: 'center',
            },
          },
        ]);
      }

      if (horarioIndex === 6) {
        linhas.push([
          {
            content: 'TARDE',
            colSpan: 6,
            styles: {
              fillColor: [255, 255, 255],
              textColor: 0,
              fontStyle: 'bold',
              halign: 'center',
            },
          },
        ]);
      }

      if (horarioIndex === 12) {
        linhas.push([
          {
            content: 'NOITE',
            colSpan: 6,
            styles: {
              fillColor: [255, 255, 255],
              textColor: 0,
              fontStyle: 'bold',
              halign: 'center',
            },
          },
        ]);
      }

      // Monta a linha normal de horários
      const celulas = this.diasSemana.map((_, diaIndex) => {
        const idHorario = this.obterIdHorario(diaIndex, horarioIndex);

        return obterTextoEstado(idHorario);
      });

      linhas.push([horario.hora, ...celulas]);
    });

    autoTable(documento, {
      head: cabecalho,
      body: linhas,
      startY: 22,
      theme: 'grid',

      pageBreak: 'avoid',
      rowPageBreak: 'avoid',

      margin: {
        top: 22,
        right: 8,
        bottom: 8,
        left: 8,
      },

      styles: {
        halign: 'center',
        valign: 'middle',
        fontSize: 9,
        cellPadding: 2,
        minCellHeight: 7,
      },

      headStyles: {
        fillColor: [49, 86, 163],
        textColor: 255,
        fontStyle: 'bold',
      },

      columnStyles: {
        0: {
          cellWidth: 20,
          fontStyle: 'bold',
        },
      },

      didParseCell: (dados) => {
        if (dados.section !== 'body') {
          return;
        }

        // Ignora as linhas de divisão dos turnos
        if (dados.cell.colSpan === 6) {
          return;
        }

        if (dados.column.index === 0) {
          return;
        }

        switch (dados.cell.raw) {
          case 'Disponível':
            dados.cell.styles.fillColor = [220, 252, 231];
            dados.cell.styles.textColor = [22, 101, 52];
            break;

          case 'Indisponível':
            dados.cell.styles.fillColor = [254, 226, 226];
            dados.cell.styles.textColor = [153, 27, 27];
            break;

          default:
            dados.cell.styles.fillColor = [243, 244, 246];
            dados.cell.styles.textColor = [107, 114, 128];
        }
      },
    });

    const justificativa = this.justificativa().trim();

    if (justificativa) {
      const finalY =
        (
          documento as jsPDF & {
            lastAutoTable?: { finalY: number };
          }
        ).lastAutoTable?.finalY ?? 22;

      const alturaPagina = documento.internal.pageSize.getHeight();
      const larguraPagina = documento.internal.pageSize.getWidth();

      const linhasJustificativa = documento.splitTextToSize(justificativa, larguraPagina - 16);

      const alturaTexto = linhasJustificativa.length * 3.5;
      const posicaoY = finalY + 5;

      if (posicaoY + 8 + alturaTexto <= alturaPagina - 8) {
        documento.setFontSize(8);
        documento.setFont('helvetica', 'bold');
        documento.text('Justificativa dos horários indisponíveis:', 8, posicaoY);

        documento.setFont('helvetica', 'normal');
        documento.text(linhasJustificativa, 8, posicaoY + 5);
      }
    }

    const nomeArquivo = professor.Nome.normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_');

    documento.save(`disponibilidade_${nomeArquivo}.pdf`);
  }

  abrirJustificativa(): void {
    this.mostrarJustificativa.set(true);
  }

  fecharJustificativa(): void {
    this.mostrarJustificativa.set(false);
  }

  private calcularTurnosDisponiveis(): void {
    const estados = this.estadosHorarios();

    let quantidade = 0;

    const turnos = [
      { inicio: 0, fim: 6 },
      { inicio: 6, fim: 12 },
      { inicio: 12, fim: 16 },
    ];

    for (let dia = 0; dia < 5; dia++) {
      for (const turno of turnos) {
        let selecionados = 0;

        for (let i = turno.inicio; i < turno.fim; i++) {
          const idHorario = this.obterIdHorario(dia, i);

          if (estados[idHorario] === 'DISPONIVEL') {
            selecionados++;
          }
        }

        if (selecionados >= CONFIGURACAO_DISPONIBILIDADE.MIN_HORARIOS_POR_TURNO) {
          quantidade++;
        }
      }
    }

    this.quantidadeTurnosDisponiveis.set(quantidade);
  }
}
