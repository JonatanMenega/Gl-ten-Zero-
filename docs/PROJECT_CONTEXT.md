# Glúten Zero — Memória e continuidade do projeto

Última atualização: 2026-12-03

Este documento registra decisões, funcionalidades, arquitetura conhecida, verificações e pendências para que o desenvolvimento continue sem perder o contexto. Atualize-o sempre que uma decisão relevante ou mudança técnica for feita.

## 1. Objetivo do produto

Construir um aplicativo responsivo para ajudar pessoas que precisam ou preferem evitar glúten a:
- encontrar produtos e consultar informações relevantes;
- comparar preços por embalagem e por kg/litro;
- identificar o mercado, supermercado ou comércio que oferece cada produto;
- consultar ofertas válidas e atualizadas;
- escanear códigos de barras;
- consultar receitas ilustradas;
- enviar produtos, fotos de rótulos e ofertas para contribuição comunitária;
- permitir moderação administrativa antes de publicar informações comunitárias.

O princípio central é confiabilidade: não inventar preços, lojas, fotos, ingredientes ou declarações de ausência de glúten. Separar sempre a confirmação do preço da confirmação de segurança alimentar.

## 2. Requisitos de produto e qualidade

### Catálogo
- Exibir nome, marca, descrição, categoria, quantidade/peso/volume, código de barras e imagem real da embalagem quando disponível.
- Informar a loja/comércio relacionado à oferta e a localização quando houver evidência.
- Permitir filtros por categoria e empresa/loja.
- Comparar preço da embalagem e preço unitário (kg/litro) somente quando os dados necessários existirem.
- Não inventar imagem. Se não houver correspondência confiável, usar estado visual de ausência de imagem.
- Fontes externas de catálogo, como Open Food Facts, podem ajudar com dados e fotos; confirmar correspondência por código de barras sempre que possível e por nome/marca quando necessário.

### Evidência sobre glúten
Manter níveis distintos de evidência, sem transformar ausência de ingredientes óbvios em garantia:
1. rótulo declara “não contém glúten”/“sem glúten”, verificado na embalagem;
2. fabricante confirma ausência;
3. fonte externa afirma que é sem glúten, mas rótulo ainda não foi verificado;
4. ingredientes parecem não conter fontes de glúten, mas contaminação cruzada não está esclarecida;
5. aguardando revisão;
6. desconhecido/sem informação suficiente.

Preço verificado não significa glúten verificado. Não dar aconselhamento médico; exibir a informação e a origem da evidência.

### Ofertas e preços
- Mostrar nome da loja, preço, fonte, data de observação e validade.
- Nunca apresentar preço expirado ou antigo como atual.
- Só atualizar preço a partir de fonte verificável e permitida (feed/API oficial, integração autorizada ou fonte pública cujos termos permitam o uso).
- Não contornar termos de uso, robots.txt, autenticação ou controles dos sites.
- Se a fonte falhar, marcar o dado como desatualizado/indisponível; não inventar substituto.
- Meta acordada: atualização automática recorrente das ofertas, com histórico de execução e validade explícita.
- Importante: filtro de validade/frescor na interface não equivale a coleta automática. A automação de atualização ainda precisa ser implementada com fontes adequadas.

### Receitas
- As receitas devem ter imagens ilustrativas do prato, além de categorias e busca.
- Favoritar receitas e adicionar ingredientes faltantes à lista de compras.
- Exibir alertas pertinentes sobre ingredientes e contaminação cruzada.
- Imagem da receita deve corresponder ao prato; não reutilizar ícone genérico como se fosse foto.

### Scanner
- Abrir câmera sob ação do usuário, pedir permissão e preferir câmera traseira.
- Exibir o vídeo dentro do componente de scanner.
- Tratar permissões negadas, câmera indisponível/ocupada e erros de inicialização com mensagens claras.
- Se BarcodeDetector não existir, ainda permitir abrir a câmera e oferecer entrada manual do código; não bloquear o acesso à câmera por falta dessa API.
- Scanner depende de HTTPS e da permissão do navegador.
- Teste de compilação/publicação não prova funcionamento físico da câmera; validar em aparelho real.

## 3. Stack e integrações

- Frontend: React + TypeScript + Vite.
- Backend/dados/autenticação: Supabase.
- Hospedagem/deploy: Vercel.
- Repositório: https://github.com/JonatanMenega/Gl-ten-Zero-
- Projeto Supabase: `yvmxhvurlcoizysftpqr`.
- Projeto Vercel: `gl-ten-zero` (ID `prj_7tweLXAW1I3UbMYUKr4609QMshFy`).
- Fontes externas consideradas: Open Food Facts para dados de produtos/imagens; portais/encartes de varejo apenas quando a fonte e o uso forem permitidos.
- Não registrar segredos, tokens, senhas ou chaves neste documento nem no Git.

## 4. Componentes e funcionalidades já trabalhados

### Receitas
Arquivos conhecidos:
- `src/components/RecipesPage.tsx`
- `src/components/recipes.css`

Já implementados: categorias, busca, favoritos em armazenamento local, inclusão de ingredientes faltantes na lista de compras e alertas de ingredientes/contaminação cruzada. Há seis receitas de demonstração com imagens adicionadas em alteração recente. Conferir se todas as URLs de imagem continuam acessíveis e se cada imagem representa a receita.

### Comunidade e scanner
Arquivos conhecidos:
- `src/components/CommunityPage.tsx`
- `src/components/community.css`

Já trabalhados: leitura de código de barras com BarcodeDetector quando disponível, consulta alternativa ao Open Food Facts, entrada manual, submissão de produto, upload de foto de rótulo para bucket privado `community-products` (limite conhecido de 5 MB; JPG/PNG/WebP), campos de marca, quantidade, ingredientes, alergênicos, classificação de glúten, preço, loja e localização aproximada. Submissões passam por moderação.

A correção mais recente do scanner inicializa a câmera no momento correto, trata permissão e prefere a câmera traseira; o fallback de entrada manual permanece. CSS de vídeo está em `src/components/community.css`, classe `.community-scanner video`.

### Administração
Arquivos conhecidos:
- `src/components/AdminPage.tsx`
- `src/components/admin.css`

Já trabalhados: verificação de administrador por `is_app_admin`, fila de moderação, acesso a fotos assinadas, aprovação/rejeição de produtos e revisão de preços. O administrador principal foi cadastrado no banco. Ainda é importante testar o fluxo no navegador com uma sessão autenticada real.

### Aplicação principal
- `src/App.tsx` integra páginas, catálogo, filtros, lista e ofertas.
- `src/components/ProductImage.tsx` tenta resolver fotos reais por EAN exato primeiro e, se não houver resultado, por nome/marca com correspondência mínima; não deve substituir embalagem por imagem genérica.
- `src/lib/openFoodFacts.ts` consulta Open Food Facts e inclui lookup de produto por código de barras.
- `src/styles.css` recebeu aumento de tamanhos de texto nos filtros, resultados, descrições, navegação, formulários e informações de segurança; miniaturas de embalagem maiores.
- Filtros de categoria e empresa foram adicionados.
- Empresas/lojas exibidas nos filtros derivam das ofertas/preços disponíveis; rever se for necessário um diretório independente de varejistas.

## 5. Dados e banco — estado conhecido, sujeito a nova consulta

Em verificação anterior:
- 14 produtos; após pesquisa em dezembro de 2026 foram adicionados 4 itens com código EAN e foto real de embalagem, totalizando 18 produtos cadastrados (confirmar novamente em consulta futura);
- 2 lojas;
- 1 observação de preço;
- nenhuma Supabase Edge Function implantada.

A única observação de preço verificada na ocasião era brownie proteico sem glúten, Carrefour Canoas, R$ 8,99, fonte de encarte, observada em 2026-12-02 e válida até 2026-12-02. Essa oferta está expirada após essa data e não deve aparecer como atual.

Produtos adicionais anteriormente cadastrados:
- Cogumelo Inteiro Adigel 100 g, EAN 7897106801548;
- Iogurte Grego Frutas Vermelhas Zero Lactose Vigor 100 g, EAN 7891999010735;
- Iogurte Tirol Pedaços de Coco 500 g, EAN 7896256603620;
- Iogurte Cremoso de Abacate Piá 800 g, EAN 7896348845204.

Esses produtos estavam com classificação `needs_review`; isso não equivale a confirmação de que são sem glúten. Algumas imagens foram adicionadas por URL, mas disponibilidade e correspondência precisam ser verificadas.

## 6. Regras de frescor de preços já aplicadas

Em `src/App.tsx`, a consulta de preços foi ajustada para exibir apenas observações:
- com `verification_status` entre `source_verified`, `receipt_verified`, `retailer_confirmed`;
- com `valid_until` não nulo e igual ou posterior à data local;
- observadas nos últimos 7 dias.

Isso é uma proteção contra dados vencidos, não um sistema de atualização automática.

## 7. Histórico técnico recente e estado de publicação

- Commit `531e8d731d14b6a3e35237c7c59968714d63bf60`: ocultar observações de preço expiradas/desatualizadas.
- Commit `e22332046093056b5baf710a7b7987dd6ba177fc`: `Fix camera preview initialization and permission handling`.
- CI GitHub para `e22332046093056b5baf710a7b7987dd6ba177fc`: concluído com sucesso (run #77).
- Vercel: deployment de produção READY para o commit `e22332046093056b5baf710a7b7987dd6ba177fc`.
- URL de produção/branch conhecida: https://gl-ten-zero-git-main-jonatanmenegatti0-7866s-projects.vercel.app
- URL específica do deployment: https://gl-ten-zero-gcgqbd3hu-jonatanmenegatti0-7866s-projects.vercel.app
- Consulta de erros de execução nas últimas 24 horas, na última verificação: nenhum erro encontrado.
- Atenção: não afirmar que a câmera foi testada fisicamente; foi verificado código, CI e deploy, não o hardware do aparelho.

## 8. Segurança, migrações e administração

Migrações conhecidas até a última revisão:
- `initial_schema`
- `product_alerts`
- `community_products`
- `security_and_indexes`
- `admin_moderation_and_fk_indexes`
- `moderation_queue_product_status`
- `move_admin_lookup_private_and_enforce_rls`
- `bootstrap_primary_admin_by_verified_email`
- `202612020009_consolidate_community_rls_policies`
- `202612020010_cache_auth_rls_policy_checks`
- `202612020011_private_product_alert_writer`
- `catalog_prices_and_public_store_reads`
- `use_brazil_local_date_for_offer_validity`
- `product_categories_package_details_and_unit_prices`

As funções privilegiadas foram movidas para schema privado e políticas RLS foram consolidadas em migrações anteriores. Uma verificação de segurança anterior apontou alerta sobre proteção contra senhas vazadas; revalidar no Supabase Security Advisor antes de afirmar que todos os alertas foram resolvidos.

## 9. Atualização do catálogo e tipografia — dezembro de 2026

Foram adicionados ao Supabase quatro produtos encontrados em páginas de fabricantes/varejistas e com imagens reais de embalagens correspondentes:
- Belive Bisnaguinha Tradicional 200 g — EAN 7898380412390.
- Aminna Biscoito SG com Chocolate 100 g — EAN 7898344320433.
- Aminna Biscoito SG Pão de Mel 100 g — EAN 7898344320679.
- Urbano Macarrão de Arroz Espaguete 500 g — EAN 7896038313198.

Os quatro permanecem com `label_claim_found`: a fonte publicada declara ausência de glúten, mas o rótulo físico/lote ainda deve ser conferido. Imagens são links de páginas de varejo com embalagem correspondente; validar disponibilidade dos URLs no runtime. Fontes: páginas oficiais Aminna e páginas de produto de Zona Sul, Casa Santa Luzia e Festval.

A resolução automática de imagem foi ajustada para consultar EAN exato antes de usar busca aproximada por nome/marca. A tipografia foi ampliada em catálogo, descrições, navegação e formulários, com ajustes específicos para celular. O aumento ainda precisa de revisão visual em aparelhos reais.

## 10. Próximas tarefas prioritárias

1. **Validar scanner em aparelho real:** Android/Chrome, HTTPS, permissão concedida, câmera traseira, leitura real de EAN, troca/fechamento da câmera e fallback manual.
2. **Corrigir cobertura de imagens do catálogo:** auditar produtos sem imagem; consultar por EAN primeiro; validar nome/marca/embalagem; não usar imagem genérica como foto do produto; registrar fonte e resultado.
3. **Validar imagens das receitas:** testar carregamento de cada URL em desktop e celular; fallback amigável para erro de rede.
4. **Implementar atualização automática de ofertas de verdade:** identificar fontes oficiais/autorizadas e seus termos; criar adaptadores por fonte; persistir fonte, observação, validade, status e execução; programar rotina (por exemplo Supabase Edge Function + agendamento); registrar falhas; nunca manter preço antigo como atual.
5. **Testes end-to-end:** cadastro/login, permissões, comunidade, upload, moderação admin, filtros, lista de compras, receitas e scanner.
6. **Rever banco e classificação de glúten:** manter produtos pendentes até evidência adequada; não transformar alegação de terceiros em verificação de rótulo.
7. **Verificar Security Advisor e políticas RLS** após alterações.

## 11. Como continuar o trabalho

- Antes de editar, buscar a versão atual dos arquivos no GitHub e conferir o contexto; não fazer substituições cegas.
- Após alterações, executar CI/build, acompanhar o deployment Vercel e consultar logs/erros.
- Distinguir claramente: código implementado, build aprovado, deploy publicado e teste real de uso. São níveis diferentes de validação.
- Não declarar uma funcionalidade concluída apenas porque compilou.
- Manter este documento atualizado com novos commits, decisões e pendências.
- O objetivo do usuário é que o desenvolvimento avance de forma autônoma sempre que tecnicamente possível, com perguntas apenas quando houver bloqueio real (por exemplo, necessidade de credencial ou autorização de fonte externa).


## 12. Expansão do catálogo e imagens — 2026-12-03

Nova auditoria do banco encontrou 18 produtos antes desta rodada, com 7 URLs de imagem persistidas e 8 produtos com EAN. Foram incluídos 5 itens Jasmine com códigos EAN confirmados em catálogo comercial e páginas de distribuidores/varejistas:
- Biscoito de Arroz Multigrãos 90 g — 7896283007477; imagem associada à página do distribuidor Centauro.
- Biscoito de Arroz Original 90 g — 7896283007460; imagem associada à página de produto Jaú Serve.
- Biscoito de Arroz Integral 90 g — 7896283007859.
- Biscoito de Milho Original 130 g — 7896283007484.
- Biscoito de Arroz Quinoa e Linhaça 90 g — 7896283007842.

Os cinco têm evidência `label_claim_found`, não confirmação independente do rótulo físico. Fontes de identificação: Catálogo Jasmine distribuído pela Midwest, páginas Centauro, Jaú Serve, Caeté Distribuidora, Luupa e Planta Ação. Os três últimos itens não receberam URL fixa de imagem por falta de imagem direta validada; o frontend tenta buscar imagem no Open Food Facts somente pelo EAN exato.

`src/components/ProductImage.tsx` foi endurecido: removeu a busca aproximada por nome/marca para impedir que uma embalagem de variante diferente seja mostrada como se fosse o produto cadastrado. Agora usa URL persistida do produto ou imagem retornada pela consulta do EAN exato; se não houver correspondência, mostra placeholder em vez de inventar associação.

`src/styles.css` recebeu novo ajuste mobile: nomes, informações, preços, filtros e formulários com fonte maior e miniaturas ampliadas.

Pendências: confirmar URLs de imagem em navegadores reais; validar a exibição em Android; testar scanner fisicamente; completar imagens dos três produtos Jasmine ainda sem URL fixa e continuar expansão com EAN e embalagem confirmados.
