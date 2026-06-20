# Arquitetura — {{NOME_DO_PROJETO}}

> Documento vivo (arc42 enxuto). Atualize sempre que a arquitetura mudar.
> Última atualização: {{DATA}}

## 1. Objetivos e requisitos

Descreva em 2–3 frases o que o sistema faz e para quem.

**Requisitos não-funcionais priorizados** (top 3 definidos com o usuário):

1. {{NFR_1}}
2. {{NFR_2}}
3. {{NFR_3}}

## 2. Restrições

- **Orçamento:** {{ORCAMENTO}}
- **Hospedagem:** {{HOSPEDAGEM}}
- **Legais/compliance:** {{LGPD_OU_OUTROS}}
- **Integrações obrigatórias:** {{INTEGRACOES}}

## 3. Contexto

Quem usa o sistema e com quais sistemas externos ele conversa.

![Diagrama de Contexto](assets/contexto.png)

| Ator / sistema externo | Papel | Interação |
|---|---|---|
| {{ATOR}} | {{PAPEL}} | {{INTERACAO}} |

## 4. Blocos de construção (contêineres)

As partes executáveis e como se conectam.

![Diagrama de Contêineres](assets/conteineres.png)

| Contêiner | Tecnologia | Responsabilidade |
|---|---|---|
| {{CONTEINER}} | {{TECNOLOGIA}} | {{RESPONSABILIDADE}} |

## 5. Decisões (ADRs)

Decisões registradas em `docs/adr/`:

- [0001 — {{TITULO_ADR_1}}](adr/0001-{{slug-1}}.md)
- [0002 — {{TITULO_ADR_2}}](adr/0002-{{slug-2}}.md)

## 6. Requisitos de qualidade

Como cada requisito não-funcional priorizado é atendido pela arquitetura.

| Requisito | Como é atendido |
|---|---|
| {{NFR_1}} | {{COMO_1}} |
| {{NFR_2}} | {{COMO_2}} |
| {{NFR_3}} | {{COMO_3}} |

## 7. Riscos e dívidas técnicas

O que pode dar errado e o que foi deliberadamente adiado (veja as notas do diagrama).

| Risco / dívida | Impacto | Mitigação / quando resolver |
|---|---|---|
| {{RISCO}} | {{IMPACTO}} | {{MITIGACAO}} |
