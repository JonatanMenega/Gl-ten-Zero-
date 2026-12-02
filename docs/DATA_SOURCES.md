# Fontes de produtos, preços e promoções

## 1. Open Food Facts — catálogo de produtos
- API: https://world.openfoodfacts.org
- Uso: nome, marca, código de barras, quantidade, ingredientes, alergênicos, rótulos e imagem.
- A busca textual usa o endpoint legado `/cgi/search.pl`; a API v2 permite buscas estruturadas e a v3 é a versão recomendada para novas integrações de leitura de produto.
- A base é colaborativa: dados podem estar incompletos ou incorretos. Exibir sempre a fonte e a data de atualização.
- Licenças: base ODbL e conteúdos individuais Database Contents License; imagens CC BY-SA. Preservar atribuição e obrigações share-alike.
- Respeitar limites: a documentação informa 10 buscas/min/IP e 15 leituras de produto/min/IP. O adaptador aplica intervalo de 6 segundos entre pesquisas.

## 2. Open Prices — preços observados
- API: https://prices.openfoodfacts.org/api/docs
- Uso: observações de preço por produto, loja/localidade, data e prova quando disponível.
- Consultas de leitura são públicas; escrita/autenticação depende de conta Open Food Facts.
- A base é comunitária, não é um feed oficial de promoções. Não afirmar que um preço continua vigente.
- Licença ODbL: atribuir a fonte e não misturar dados incompatíveis com redistribuição aberta.

## 3. Supermercados e varejistas
Não existe uma API pública nacional, única e garantida para promoções de todas as redes brasileiras. Cada integração deverá:
1. Preferir API/feed oficial ou parceria autorizada.
2. Respeitar termos de uso, robots, limites, direitos autorais e regras de coleta do varejista.
3. Guardar URL de origem, rede, loja/região, data/hora de coleta, preço normal e promocional, regras (clube/CPF/quantidade) e validade quando publicada.
4. Não tratar preço de e-commerce como preço garantido na loja física.

## 4. Preço médio e faixa
Calcular estatísticas somente para o mesmo produto (EAN quando disponível), moeda, unidade/quantidade comparável e região, usando observações recentes (padrão 30 dias). Exibir mínimo, mediana e máximo, quantidade de observações e período. Se não houver amostra suficiente, exibir “sem histórico local suficiente”, nunca inventar faixa.

## 5. Segurança alimentar
O catálogo é auxiliar e não certifica alimentos. Um rótulo/tags “sem glúten” encontrado na fonte não é uma garantia clínica ou legal atual. Exibir nível de evidência, origem e data; sinalizar “confirmar embalagem/fabricante” quando desconhecido ou conflitante. Nunca inferir segurança apenas pelo nome, categoria ou imagem.
