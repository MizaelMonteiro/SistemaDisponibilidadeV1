import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';

import { Horario } from '../../services/horario';
import { HorariosService } from '../../services/horario-service';
import { DisponibilidadeService } from '../../services/disponibilidade-service';
import { ProfessorService } from '../../services/professor-service';
import { UsuariosService } from '../../services/usuarios-service';
import { CONFIGURACAO_DISPONIBILIDADE } from '../../configs/disponibilidade';

import { EstadoDisponibilidade } from '../../services/disponibilidade';

import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';

interface LinhaHorario {
  hora: string;
  segunda: Horario;
  terca: Horario;
  quarta: Horario;
  quinta: Horario;
  sexta: Horario;
}

@Component({
  selector: 'app-minha-disponibilidade',
  imports: [CommonModule],
  templateUrl: './minha-disponibilidade.html',
  styleUrl: './minha-disponibilidade.scss',
})
export class MinhaDisponibilidade implements OnInit {
  readonly #horariosService = inject(HorariosService);
  readonly #disponibilidadeService = inject(DisponibilidadeService);
  readonly #professorService = inject(ProfessorService);
  readonly #usuariosService = inject(UsuariosService);

  protected nomeProfessor = signal('');
  protected linhas = signal<LinhaHorario[]>([]);

  protected estadosHorarios = signal<Record<number, EstadoDisponibilidade>>({});

  protected mostrarJustificativa = signal(false);
  protected justificativa = signal('');

  protected horarios = signal<Horario[]>([]);
  protected quantidadeTurnosDisponiveis = signal(0);

  ngOnInit(): void {
    this.buscarJustificativa();
    this.buscarProfessor();

    this.#horariosService.obterTodos().subscribe({
      next: (horarios) => {
        this.horarios.set(horarios);
        this.montarGrade(horarios);
        this.buscarDisponibilidade();
      },
      error: (erro) => {
        console.error('Erro ao buscar horários:', erro);
      },
    });
  }

  private buscarProfessor(): void {
    this.#professorService.buscarProfessor().subscribe({
      next: (professor) => {
        this.nomeProfessor.set(professor.Nome);
      },
      error: (erro) => {
        console.error('Erro ao buscar professor:', erro);
      },
    });
  }

  private montarGrade(horarios: Horario[]): void {
    const horariosOrdenados = [...horarios].sort((a, b) => a.IdHorario - b.IdHorario);

    if (horariosOrdenados.length !== 80) {
      console.error(
        `Quantidade inesperada de horários: ${horariosOrdenados.length}. Esperado: 80.`,
      );
      return;
    }

    const novasLinhas: LinhaHorario[] = [];

    for (let i = 0; i < 16; i++) {
      novasLinhas.push({
        hora: horariosOrdenados[i].HoraInicio.slice(0, 5),
        segunda: horariosOrdenados[i],
        terca: horariosOrdenados[i + 16],
        quarta: horariosOrdenados[i + 32],
        quinta: horariosOrdenados[i + 48],
        sexta: horariosOrdenados[i + 64],
      });
    }

    this.linhas.set(novasLinhas);
  }

  private buscarDisponibilidade(): void {
    this.#disponibilidadeService.buscarDisponibilidade().subscribe({
      next: (disponibilidades) => {
        const estados: Record<number, EstadoDisponibilidade> = {};

        for (const disponibilidade of disponibilidades) {
          estados[disponibilidade.IdHorario] = disponibilidade.Estado;
        }

        this.estadosHorarios.set(estados);

        this.atualizarQuantidadeTurnosDisponiveis();
      },

      error: (erro) => {
        console.error('Erro ao buscar disponibilidade:', erro);
      },
    });
  }

  protected obterEstado(idHorario: number): EstadoDisponibilidade {
    return this.estadosHorarios()[idHorario] ?? 'NAO_INFORMADO';
  }

  private atualizarQuantidadeTurnosDisponiveis(): void {
    const turnos = new Map<string, number>();

    for (const horario of this.horarios()) {
      const chave = `${horario.DiaSemana}-${horario.Turno}`;

      if (this.obterEstado(horario.IdHorario) === 'DISPONIVEL') {
        turnos.set(chave, (turnos.get(chave) ?? 0) + 1);
      }
    }

    let quantidadeDisponivel = 0;

    for (const quantidade of turnos.values()) {
      if (quantidade >= CONFIGURACAO_DISPONIBILIDADE.MIN_HORARIOS_POR_TURNO) {
        quantidadeDisponivel++;
      }
    }

    this.quantidadeTurnosDisponiveis.set(quantidadeDisponivel);
  }

  protected abrirJustificativa(): void {
    this.mostrarJustificativa.set(true);
  }

  protected fecharJustificativa(): void {
    this.mostrarJustificativa.set(false);
  }

  private buscarJustificativa(): void {
    this.#disponibilidadeService.buscarMinhaJustificativa().subscribe({
      next: (resposta) => {
        this.justificativa.set(resposta?.Justificativa || '');
      },
      error: (erro) => {
        console.error('Erro ao buscar justificativa:', erro);
        console.error('Mensagem do backend:', erro.error);
      },
    });
  }

  protected get estaLogado(): boolean {
    return localStorage.getItem('token') !== null;
  }

  protected logout(): void {
    this.#usuariosService.logout();
  }

  protected exportarPDF(): void {
    const documento = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    documento.setFontSize(18);
    documento.text('Minha disponibilidade semanal', 8, 12);

    documento.setFontSize(12);
    documento.text(`Professor: ${this.nomeProfessor()}`, 8, 20);

    const cabecalho = [
      ['Horário', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira'],
    ];

    const obterTextoEstado = (idHorario: number): string => {
      const estado = this.obterEstado(idHorario);

      switch (estado) {
        case 'DISPONIVEL':
          return 'Disponível';

        case 'INDISPONIVEL':
          return 'Indisponível';

        default:
          return 'Não informado';
      }
    };

    const corpo: (
      | string
      | {
          content: string;
          colSpan?: number;
          styles?: object;
        }
    )[][] = [];

    this.linhas().forEach((linha, horarioIndex) => {
      // DIVISÃO DA MANHÃ
      if (horarioIndex === 0) {
        corpo.push([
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

      // DIVISÃO DA TARDE
      if (horarioIndex === 6) {
        corpo.push([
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

      // DIVISÃO DA NOITE
      if (horarioIndex === 12) {
        corpo.push([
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

      // LINHA NORMAL DE HORÁRIOS
      corpo.push([
        linha.hora,
        obterTextoEstado(linha.segunda.IdHorario),
        obterTextoEstado(linha.terca.IdHorario),
        obterTextoEstado(linha.quarta.IdHorario),
        obterTextoEstado(linha.quinta.IdHorario),
        obterTextoEstado(linha.sexta.IdHorario),
      ]);
    });

    autoTable(documento, {
      head: cabecalho,
      body: corpo,
      startY: 24,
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
        fontSize: 9,
        halign: 'center',
        valign: 'middle',
        cellPadding: 2,
        minCellHeight: 7,
      },

      headStyles: {
        fillColor: [36, 87, 167],
        textColor: 255,
        fontStyle: 'bold',
      },

      columnStyles: {
        0: {
          fontStyle: 'bold',
          cellWidth: 20,
        },
      },

      didParseCell: (dados) => {
        if (dados.section !== 'body') {
          return;
        }

        // Não aplica cores de disponibilidade nas divisões dos turnos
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

    const nomeArquivo = this.nomeProfessor()
      .trim()
      .replace(/[^a-zA-Z0-9À-ÿ_-]+/g, '_');

    documento.save(`minha_disponibilidade_${nomeArquivo || 'professor'}.pdf`);
  }
}
