'use strict';
// Idiomas da interface do cliente (português, inglês, espanhol e francês).
// Usa o idioma do sistema; se não for um destes, português. A escolha feita nas bandeiras fica guardada.
(function () {
  const IDIOMAS = ['pt', 'en', 'es', 'fr'];
  const CHAVE = 'primesushi-idioma';
  const LOCALE = { pt: 'pt-PT', en: 'en-GB', es: 'es-ES', fr: 'fr-FR' };
  const NOMES = { pt: 'Português', en: 'English', es: 'Español', fr: 'Français' };

  const T = {
    pt: {
      titulo: 'Prime Sushi Albufeira · Encomendas take away',
      tituloPedido: 'Prime Sushi · O seu pedido',
      subtitulo: 'Take away em {local}',
      verPedido: 'Ver pedido', pedido: 'Pedido',
      destaque: 'Encomende online e levante no restaurante',
      passo1: 'Escolha os pratos e a hora de levantamento.',
      passo2: 'O restaurante confirma a hora por WhatsApp ou email e indica como pagar.',
      passo3: 'Acompanhe tudo pelo link que recebe.',
      categoriasMenu: 'Categorias do menu', notaFotos: 'As fotografias são meramente ilustrativas.', aCarregarMenu: 'A carregar o menu…',
      aSuaEncomenda: 'A sua encomenda', vazio: 'Ainda não adicionou pratos.', embalagem: 'Embalagem', total: 'Total',
      levantamento: 'Levantamento', dia: 'Dia', hora: 'Hora',
      semHorarios: 'De momento não há horários disponíveis para encomendas online. Contacte o restaurante por telefone.',
      seusDados: 'Os seus dados', nome: 'Nome', receberPor: 'Receber as mensagens do pedido por',
      numeroWhatsapp: 'Número de WhatsApp', email: 'Email', notaContacto: 'Vai receber as mensagens com um link para acompanhar o pedido.',
      observacoes: 'Observações', opcional: '(opcional)', obsPlaceholder: 'Alergias, pauzinhos, molhos extra…', emailPlaceholder: 'nome@exemplo.pt',
      enviarPedido: 'Enviar pedido', aEnviar: 'A enviar…',
      notaEnviar: 'Depois de enviar, o restaurante confirma a hora. A encomenda só fica garantida depois de pagar e enviar o comprovativo.',
      pedidoEnviado: 'Pedido enviado!', numeroPedido: 'Número do pedido:', horaPedida: 'Hora pedida:', totalDois: 'Total:',
      confTexto: 'O restaurante vai confirmar a hora e indicar como pagar, bem como um link para acompanhar o pedido.',
      acompanhar: 'Acompanhar o pedido', fechar: 'Fechar',
      telefone: 'Telefone:', horarioTakeaway: 'Horário de take away', encerrado: 'encerrado', e: 'e',
      legal: 'Preços com IVA incluído.',
      ferias: 'Férias', feriasAviso: '{motivo}: de {de} a {ate} não aceitamos pedidos.',
      hoje: 'Hoje', amanha: 'Amanhã', diaHora: '{dia} às {hora}',
      dias: ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'],
      vegan: 'Vegan', vegetariano: 'Vegetariano', picante: 'Picante',
      adicionar: '+ Adicionar', adicionado: '✓ Adicionado', noPedido: '✓ {n} · Adicionar', adicionarPrato: 'Adicionar {prato}',
      retirarUm: 'Retirar um {prato}', maisUm: 'Adicionar mais um {prato}', opcaoPara: '{opcao} para {prato}',
      erroVazio: 'Adicione pelo menos um prato à encomenda.', erroNome: 'Indique o seu nome.', erroEmail: 'Indique um email válido.',
      erroTelefone: 'Indique um número de telemóvel válido.', erroDiaHora: 'Escolha o dia e a hora de levantamento.',
      erroEnviar: 'Não foi possível enviar a encomenda. Tente novamente.', erroLigacao: 'Sem ligação ao servidor. Verifique a internet e tente novamente.',
      erroCarrinho: 'O carrinho está vazio.', erroPratoNaoExiste: 'Há um prato no carrinho que já não existe no menu.',
      erroHoraIndisponivel: 'Essa hora de levantamento já não está disponível. Escolha outra, por favor.',
      erroNaoEncontrado: 'Não encontrámos este pedido. Confirme o link que recebeu.',
      erroTipoComprovativo: 'O comprovativo tem de ser uma imagem (JPG, PNG, WEBP, HEIC) ou um PDF.',
      erroFicheiro: 'Escolha o ficheiro do comprovativo.', erroGrande: 'O ficheiro é demasiado grande (máximo 5 MB).',
      erroJaPago: 'Esta encomenda já não está à espera de pagamento.',
      erroCancelar: 'Esta encomenda já não pode ser cancelada aqui. Contacte o restaurante.',
      erroLer: 'Não foi possível ler o ficheiro.', erroGeral: 'Ocorreu um erro.',
      // Página do pedido
      seuPedido: 'O seu pedido take away', menu: 'Menu', aCarregarPedido: 'A carregar o pedido…', pedidoN: 'Pedido n.º',
      p1: 'Pedido enviado', p2: 'Aceite pelo restaurante', p3: 'Pagamento confirmado', p4: 'Pronto a levantar',
      confirmarPagamento: 'Confirmar com pagamento',
      pagueMbway: 'Para garantir a encomenda, pague {valor} por MB WAY para o número {mbway} e envie o comprovativo.',
      pagueMbwaySem: 'Para garantir a encomenda, pague {valor} por MB WAY (o restaurante indica-lhe o número) e envie o comprovativo.',
      notaPagamento: 'Indique o número do pedido na descrição do pagamento.',
      prazo: 'Se não recebermos o comprovativo em {min} minutos, a hora pode deixar de estar reservada.',
      comprovativo: 'Comprovativo de pagamento (imagem ou PDF, até 5 MB)', enviarComprovativo: 'Enviar comprovativo',
      recusar: 'Não me serve, recusar e cancelar o pedido', temCerteza: 'Tem a certeza? Carregue de novo para cancelar o pedido.',
      resumo: 'Resumo', duvidas: 'Dúvidas? Contacte o restaurante:', ou: 'ou',
      aguardaTitulo: 'A aguardar confirmação do restaurante',
      aguardaTexto: 'Pediu para levantar a {dia} às {hora}. Vai receber uma mensagem por {canal} quando o restaurante confirmar a hora, com o link desta página. Também pode guardar esta página para voltar quando quiser.',
      novaHora: 'O restaurante propôs uma nova hora', horaConfirmada: 'Hora confirmada',
      naoFoiPossivel: 'Não foi possível às {hora}. Se esta hora lhe servir, confirme fazendo o pagamento.',
      comprovativoRejeitado: 'O restaurante não conseguiu validar o comprovativo anterior. Envie-o de novo, por favor.',
      comprovativoRecebido: 'Comprovativo recebido', aVerificar: 'O restaurante está a verificar o pagamento. Vai receber a confirmação final em breve.',
      confirmada: 'Encomenda confirmada', emPreparacao: 'Em preparação', pagamentoConfirmado: 'Pagamento confirmado. Indique o número do pedido quando chegar.',
      pronta: 'A sua encomenda está pronta!', podeVir: 'Pode vir levantá-la.', levantada: 'Encomenda levantada', obrigado: 'Obrigado e bom apetite!',
      recusada: 'Pedido não aceite', recusadaTexto: 'Lamentamos, mas o restaurante não consegue aceitar este pedido.',
      cancelada: 'Pedido cancelado', mensagemRestaurante: 'Mensagem do restaurante: {texto}',
      // Proteção de dados, livro de reclamações e alergénios
      livroReclamacoes: 'Livro de Reclamações',
      privacidade: 'Política de privacidade',
      notaPrivacidade: 'Usamos os seus dados só para tratar este pedido.',
      alergenios: 'Alergénios',
      notaAlergenios: 'Os alergénios de cada prato estão indicados no menu. Se tem alguma alergia, indique-a nas observações ou ligue-nos antes de encomendar.',
      notaAlergeniosSem: 'Tem alguma alergia? Ligue-nos antes de encomendar e dizemos-lhe que alergénios tem cada prato.',
      erroPendentes: 'Já tem pedidos à espera de confirmação. Aguarde a resposta do restaurante ou contacte-o por telefone.',
      erroMuitosPedidos: 'Fez demasiados pedidos seguidos. Tente de novo mais tarde ou contacte o restaurante por telefone.',
      erroMuitosFicheiros: 'Enviou demasiados ficheiros seguidos. Tente de novo mais tarde ou contacte o restaurante por telefone.',
      nomesAlergenios: { gluten: 'Glúten', crustaceos: 'Crustáceos', ovos: 'Ovos', peixe: 'Peixe', amendoim: 'Amendoim', soja: 'Soja', leite: 'Leite', frutos_casca_rija: 'Frutos de casca rija', aipo: 'Aipo', mostarda: 'Mostarda', sesamo: 'Sésamo', sulfitos: 'Sulfitos', tremoco: 'Tremoço', moluscos: 'Moluscos' },
    },
    en: {
      titulo: 'Prime Sushi Albufeira · Takeaway orders',
      tituloPedido: 'Prime Sushi · Your order',
      subtitulo: 'Takeaway in {local}',
      verPedido: 'View order', pedido: 'Order',
      destaque: 'Order online and pick up at the restaurant',
      passo1: 'Choose your dishes and pickup time.',
      passo2: 'The restaurant confirms the time by WhatsApp or email and tells you how to pay.',
      passo3: 'Follow everything through the link you receive.',
      categoriasMenu: 'Menu categories', notaFotos: 'Photos are for illustration purposes only.', aCarregarMenu: 'Loading the menu…',
      aSuaEncomenda: 'Your order', vazio: 'You have not added any dishes yet.', embalagem: 'Packaging', total: 'Total',
      levantamento: 'Pickup', dia: 'Day', hora: 'Time',
      semHorarios: 'There are no times available for online orders at the moment. Please call the restaurant.',
      seusDados: 'Your details', nome: 'Name', receberPor: 'Receive order messages by',
      numeroWhatsapp: 'WhatsApp number', email: 'Email', notaContacto: 'You will receive messages with a link to follow your order.',
      observacoes: 'Notes', opcional: '(optional)', obsPlaceholder: 'Allergies, chopsticks, extra sauces…', emailPlaceholder: 'name@example.com',
      enviarPedido: 'Send order', aEnviar: 'Sending…',
      notaEnviar: 'After you send it, the restaurant confirms the time. Your order is only guaranteed once you pay and send the proof of payment.',
      pedidoEnviado: 'Order sent!', numeroPedido: 'Order number:', horaPedida: 'Requested time:', totalDois: 'Total:',
      confTexto: 'The restaurant will confirm the time and tell you how to pay, together with a link to follow your order.',
      acompanhar: 'Follow your order', fechar: 'Close',
      telefone: 'Phone:', horarioTakeaway: 'Takeaway hours', encerrado: 'closed', e: 'and',
      legal: 'Prices include VAT.',
      ferias: 'Holidays', feriasAviso: '{motivo}: from {de} to {ate} we are not taking orders.',
      hoje: 'Today', amanha: 'Tomorrow', diaHora: '{dia} at {hora}',
      dias: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      vegan: 'Vegan', vegetariano: 'Vegetarian', picante: 'Spicy',
      adicionar: '+ Add', adicionado: '✓ Added', noPedido: '✓ {n} · Add', adicionarPrato: 'Add {prato}',
      retirarUm: 'Remove one {prato}', maisUm: 'Add one more {prato}', opcaoPara: '{opcao} for {prato}',
      erroVazio: 'Add at least one dish to your order.', erroNome: 'Please enter your name.', erroEmail: 'Please enter a valid email.',
      erroTelefone: 'Please enter a valid mobile number.', erroDiaHora: 'Choose the pickup day and time.',
      erroEnviar: 'The order could not be sent. Please try again.', erroLigacao: 'No connection to the server. Check your internet and try again.',
      erroCarrinho: 'Your order is empty.', erroPratoNaoExiste: 'A dish in your order is no longer on the menu.',
      erroHoraIndisponivel: 'That pickup time is no longer available. Please choose another one.',
      erroNaoEncontrado: 'We could not find this order. Please check the link you received.',
      erroTipoComprovativo: 'The proof of payment must be an image (JPG, PNG, WEBP, HEIC) or a PDF.',
      erroFicheiro: 'Choose the proof of payment file.', erroGrande: 'The file is too large (maximum 5 MB).',
      erroJaPago: 'This order is no longer waiting for payment.',
      erroCancelar: 'This order can no longer be cancelled here. Please contact the restaurant.',
      erroLer: 'The file could not be read.', erroGeral: 'Something went wrong.',
      seuPedido: 'Your takeaway order', menu: 'Menu', aCarregarPedido: 'Loading your order…', pedidoN: 'Order no.',
      p1: 'Order sent', p2: 'Accepted by the restaurant', p3: 'Payment confirmed', p4: 'Ready for pickup',
      confirmarPagamento: 'Confirm with payment',
      pagueMbway: 'To secure your order, pay {valor} by MB WAY to {mbway} and send the proof of payment.',
      pagueMbwaySem: 'To secure your order, pay {valor} by MB WAY (the restaurant will give you the number) and send the proof of payment.',
      notaPagamento: 'Please include the order number in the payment description.',
      prazo: 'If we do not receive the proof of payment within {min} minutes, the time may no longer be reserved.',
      comprovativo: 'Proof of payment (image or PDF, up to 5 MB)', enviarComprovativo: 'Send proof of payment',
      recusar: 'This does not suit me, decline and cancel the order', temCerteza: 'Are you sure? Tap again to cancel the order.',
      resumo: 'Summary', duvidas: 'Questions? Contact the restaurant:', ou: 'or',
      aguardaTitulo: 'Waiting for the restaurant to confirm',
      aguardaTexto: 'You asked to pick up on {dia} at {hora}. You will receive a message by {canal} when the restaurant confirms the time, with the link to this page. You can also bookmark this page to come back at any time.',
      novaHora: 'The restaurant suggested a new time', horaConfirmada: 'Time confirmed',
      naoFoiPossivel: '{hora} was not possible. If this time suits you, confirm by paying.',
      comprovativoRejeitado: 'The restaurant could not validate the previous proof of payment. Please send it again.',
      comprovativoRecebido: 'Proof of payment received', aVerificar: 'The restaurant is checking the payment. You will receive the final confirmation soon.',
      confirmada: 'Order confirmed', emPreparacao: 'Being prepared', pagamentoConfirmado: 'Payment confirmed. Please give your order number when you arrive.',
      pronta: 'Your order is ready!', podeVir: 'You can come and pick it up.', levantada: 'Order picked up', obrigado: 'Thank you and enjoy your meal!',
      recusada: 'Order not accepted', recusadaTexto: 'We are sorry, but the restaurant cannot accept this order.',
      cancelada: 'Order cancelled', mensagemRestaurante: 'Message from the restaurant: {texto}',
      // Proteção de dados, livro de reclamações e alergénios
      livroReclamacoes: 'Complaints Book',
      privacidade: 'Privacy policy',
      notaPrivacidade: 'We only use your details to handle this order.',
      alergenios: 'Allergens',
      notaAlergenios: 'The allergens in each dish are shown on the menu. If you have an allergy, mention it in the notes or call us before ordering.',
      notaAlergeniosSem: 'Do you have an allergy? Call us before ordering and we will tell you which allergens each dish contains.',
      erroPendentes: 'You already have orders waiting for confirmation. Please wait for the restaurant to reply or call them.',
      erroMuitosPedidos: 'Too many orders in a row. Please try again later or call the restaurant.',
      erroMuitosFicheiros: 'Too many files in a row. Please try again later or call the restaurant.',
      nomesAlergenios: { gluten: 'Gluten', crustaceos: 'Crustaceans', ovos: 'Eggs', peixe: 'Fish', amendoim: 'Peanuts', soja: 'Soy', leite: 'Milk', frutos_casca_rija: 'Tree nuts', aipo: 'Celery', mostarda: 'Mustard', sesamo: 'Sesame', sulfitos: 'Sulphites', tremoco: 'Lupin', moluscos: 'Molluscs' },
    },
    es: {
      titulo: 'Prime Sushi Albufeira · Pedidos para llevar',
      tituloPedido: 'Prime Sushi · Su pedido',
      subtitulo: 'Para llevar en {local}',
      verPedido: 'Ver pedido', pedido: 'Pedido',
      destaque: 'Pida online y recójalo en el restaurante',
      passo1: 'Elija los platos y la hora de recogida.',
      passo2: 'El restaurante confirma la hora por WhatsApp o email y le indica cómo pagar.',
      passo3: 'Siga todo con el enlace que recibe.',
      categoriasMenu: 'Categorías del menú', notaFotos: 'Las fotografías son meramente ilustrativas.', aCarregarMenu: 'Cargando el menú…',
      aSuaEncomenda: 'Su pedido', vazio: 'Todavía no ha añadido platos.', embalagem: 'Embalaje', total: 'Total',
      levantamento: 'Recogida', dia: 'Día', hora: 'Hora',
      semHorarios: 'En este momento no hay horarios disponibles para pedidos online. Llame al restaurante.',
      seusDados: 'Sus datos', nome: 'Nombre', receberPor: 'Recibir los mensajes del pedido por',
      numeroWhatsapp: 'Número de WhatsApp', email: 'Email', notaContacto: 'Recibirá los mensajes con un enlace para seguir el pedido.',
      observacoes: 'Observaciones', opcional: '(opcional)', obsPlaceholder: 'Alergias, palillos, salsas extra…', emailPlaceholder: 'nombre@ejemplo.es',
      enviarPedido: 'Enviar pedido', aEnviar: 'Enviando…',
      notaEnviar: 'Después de enviarlo, el restaurante confirma la hora. El pedido solo queda garantizado después de pagar y enviar el justificante.',
      pedidoEnviado: '¡Pedido enviado!', numeroPedido: 'Número de pedido:', horaPedida: 'Hora solicitada:', totalDois: 'Total:',
      confTexto: 'El restaurante confirmará la hora y le indicará cómo pagar, junto con un enlace para seguir el pedido.',
      acompanhar: 'Seguir el pedido', fechar: 'Cerrar',
      telefone: 'Teléfono:', horarioTakeaway: 'Horario para llevar', encerrado: 'cerrado', e: 'y',
      legal: 'Precios con IVA incluido.',
      ferias: 'Vacaciones', feriasAviso: '{motivo}: del {de} al {ate} no aceptamos pedidos.',
      hoje: 'Hoy', amanha: 'Mañana', diaHora: '{dia} a las {hora}',
      dias: ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
      vegan: 'Vegano', vegetariano: 'Vegetariano', picante: 'Picante',
      adicionar: '+ Añadir', adicionado: '✓ Añadido', noPedido: '✓ {n} · Añadir', adicionarPrato: 'Añadir {prato}',
      retirarUm: 'Quitar un {prato}', maisUm: 'Añadir otro {prato}', opcaoPara: '{opcao} para {prato}',
      erroVazio: 'Añada al menos un plato al pedido.', erroNome: 'Indique su nombre.', erroEmail: 'Indique un email válido.',
      erroTelefone: 'Indique un número de móvil válido.', erroDiaHora: 'Elija el día y la hora de recogida.',
      erroEnviar: 'No se ha podido enviar el pedido. Inténtelo de nuevo.', erroLigacao: 'Sin conexión con el servidor. Compruebe internet e inténtelo de nuevo.',
      erroCarrinho: 'El pedido está vacío.', erroPratoNaoExiste: 'Hay un plato en el pedido que ya no está en el menú.',
      erroHoraIndisponivel: 'Esa hora de recogida ya no está disponible. Elija otra, por favor.',
      erroNaoEncontrado: 'No hemos encontrado este pedido. Compruebe el enlace que ha recibido.',
      erroTipoComprovativo: 'El justificante debe ser una imagen (JPG, PNG, WEBP, HEIC) o un PDF.',
      erroFicheiro: 'Elija el archivo del justificante.', erroGrande: 'El archivo es demasiado grande (máximo 5 MB).',
      erroJaPago: 'Este pedido ya no está a la espera de pago.',
      erroCancelar: 'Este pedido ya no se puede cancelar aquí. Contacte con el restaurante.',
      erroLer: 'No se ha podido leer el archivo.', erroGeral: 'Se ha producido un error.',
      seuPedido: 'Su pedido para llevar', menu: 'Menú', aCarregarPedido: 'Cargando el pedido…', pedidoN: 'Pedido n.º',
      p1: 'Pedido enviado', p2: 'Aceptado por el restaurante', p3: 'Pago confirmado', p4: 'Listo para recoger',
      confirmarPagamento: 'Confirmar con el pago',
      pagueMbway: 'Para garantizar el pedido, pague {valor} por MB WAY al número {mbway} y envíe el justificante.',
      pagueMbwaySem: 'Para garantizar el pedido, pague {valor} por MB WAY (el restaurante le indicará el número) y envíe el justificante.',
      notaPagamento: 'Indique el número del pedido en la descripción del pago.',
      prazo: 'Si no recibimos el justificante en {min} minutos, la hora puede dejar de estar reservada.',
      comprovativo: 'Justificante de pago (imagen o PDF, hasta 5 MB)', enviarComprovativo: 'Enviar justificante',
      recusar: 'No me viene bien, rechazar y cancelar el pedido', temCerteza: '¿Está seguro? Pulse de nuevo para cancelar el pedido.',
      resumo: 'Resumen', duvidas: '¿Dudas? Contacte con el restaurante:', ou: 'o',
      aguardaTitulo: 'Esperando la confirmación del restaurante',
      aguardaTexto: 'Ha pedido recoger el {dia} a las {hora}. Recibirá un mensaje por {canal} cuando el restaurante confirme la hora, con el enlace a esta página. También puede guardar esta página para volver cuando quiera.',
      novaHora: 'El restaurante ha propuesto una nueva hora', horaConfirmada: 'Hora confirmada',
      naoFoiPossivel: 'No ha sido posible a las {hora}. Si esta hora le viene bien, confirme realizando el pago.',
      comprovativoRejeitado: 'El restaurante no ha podido validar el justificante anterior. Envíelo de nuevo, por favor.',
      comprovativoRecebido: 'Justificante recibido', aVerificar: 'El restaurante está comprobando el pago. Recibirá la confirmación final en breve.',
      confirmada: 'Pedido confirmado', emPreparacao: 'En preparación', pagamentoConfirmado: 'Pago confirmado. Indique el número del pedido al llegar.',
      pronta: '¡Su pedido está listo!', podeVir: 'Ya puede venir a recogerlo.', levantada: 'Pedido recogido', obrigado: '¡Gracias y buen provecho!',
      recusada: 'Pedido no aceptado', recusadaTexto: 'Lo sentimos, pero el restaurante no puede aceptar este pedido.',
      cancelada: 'Pedido cancelado', mensagemRestaurante: 'Mensaje del restaurante: {texto}',
      // Proteção de dados, livro de reclamações e alergénios
      livroReclamacoes: 'Libro de Reclamaciones',
      privacidade: 'Política de privacidad',
      notaPrivacidade: 'Solo usamos sus datos para gestionar este pedido.',
      alergenios: 'Alérgenos',
      notaAlergenios: 'Los alérgenos de cada plato se indican en el menú. Si tiene alguna alergia, indíquela en las observaciones o llámenos antes de pedir.',
      notaAlergeniosSem: '¿Tiene alguna alergia? Llámenos antes de pedir y le diremos qué alérgenos tiene cada plato.',
      erroPendentes: 'Ya tiene pedidos pendientes de confirmación. Espere la respuesta del restaurante o llame por teléfono.',
      erroMuitosPedidos: 'Ha hecho demasiados pedidos seguidos. Inténtelo más tarde o llame al restaurante.',
      erroMuitosFicheiros: 'Ha enviado demasiados archivos seguidos. Inténtelo más tarde o llame al restaurante.',
      nomesAlergenios: { gluten: 'Gluten', crustaceos: 'Crustáceos', ovos: 'Huevos', peixe: 'Pescado', amendoim: 'Cacahuetes', soja: 'Soja', leite: 'Leche', frutos_casca_rija: 'Frutos de cáscara', aipo: 'Apio', mostarda: 'Mostaza', sesamo: 'Sésamo', sulfitos: 'Sulfitos', tremoco: 'Altramuces', moluscos: 'Moluscos' },
    },
    fr: {
      titulo: 'Prime Sushi Albufeira · Commandes à emporter',
      tituloPedido: 'Prime Sushi · Votre commande',
      subtitulo: 'À emporter à {local}',
      verPedido: 'Voir la commande', pedido: 'Commande',
      destaque: 'Commandez en ligne et retirez au restaurant',
      passo1: 'Choisissez vos plats et l\'heure de retrait.',
      passo2: 'Le restaurant confirme l\'heure par WhatsApp ou e-mail et vous indique comment payer.',
      passo3: 'Suivez tout grâce au lien que vous recevez.',
      categoriasMenu: 'Catégories du menu', notaFotos: 'Les photos sont non contractuelles.', aCarregarMenu: 'Chargement du menu…',
      aSuaEncomenda: 'Votre commande', vazio: 'Vous n\'avez encore ajouté aucun plat.', embalagem: 'Emballage', total: 'Total',
      levantamento: 'Retrait', dia: 'Jour', hora: 'Heure',
      semHorarios: 'Aucun horaire n\'est disponible pour les commandes en ligne pour le moment. Appelez le restaurant.',
      seusDados: 'Vos coordonnées', nome: 'Nom', receberPor: 'Recevoir les messages de la commande par',
      numeroWhatsapp: 'Numéro WhatsApp', email: 'E-mail', notaContacto: 'Vous recevrez les messages avec un lien pour suivre votre commande.',
      observacoes: 'Remarques', opcional: '(facultatif)', obsPlaceholder: 'Allergies, baguettes, sauces en plus…', emailPlaceholder: 'nom@exemple.fr',
      enviarPedido: 'Envoyer la commande', aEnviar: 'Envoi…',
      notaEnviar: 'Après l\'envoi, le restaurant confirme l\'heure. La commande n\'est garantie qu\'après paiement et envoi du justificatif.',
      pedidoEnviado: 'Commande envoyée !', numeroPedido: 'Numéro de commande :', horaPedida: 'Heure demandée :', totalDois: 'Total :',
      confTexto: 'Le restaurant confirmera l\'heure et vous indiquera comment payer, avec un lien pour suivre votre commande.',
      acompanhar: 'Suivre la commande', fechar: 'Fermer',
      telefone: 'Téléphone :', horarioTakeaway: 'Horaires à emporter', encerrado: 'fermé', e: 'et',
      legal: 'Prix TTC.',
      ferias: 'Congés', feriasAviso: '{motivo} : du {de} au {ate}, nous ne prenons pas de commandes.',
      hoje: 'Aujourd\'hui', amanha: 'Demain', diaHora: '{dia} à {hora}',
      dias: ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'],
      vegan: 'Végan', vegetariano: 'Végétarien', picante: 'Épicé',
      adicionar: '+ Ajouter', adicionado: '✓ Ajouté', noPedido: '✓ {n} · Ajouter', adicionarPrato: 'Ajouter {prato}',
      retirarUm: 'Retirer un {prato}', maisUm: 'Ajouter un autre {prato}', opcaoPara: '{opcao} pour {prato}',
      erroVazio: 'Ajoutez au moins un plat à la commande.', erroNome: 'Indiquez votre nom.', erroEmail: 'Indiquez un e-mail valide.',
      erroTelefone: 'Indiquez un numéro de portable valide.', erroDiaHora: 'Choisissez le jour et l\'heure de retrait.',
      erroEnviar: 'La commande n\'a pas pu être envoyée. Réessayez.', erroLigacao: 'Pas de connexion au serveur. Vérifiez internet et réessayez.',
      erroCarrinho: 'La commande est vide.', erroPratoNaoExiste: 'Un plat de la commande n\'est plus au menu.',
      erroHoraIndisponivel: 'Cette heure de retrait n\'est plus disponible. Choisissez-en une autre, s\'il vous plaît.',
      erroNaoEncontrado: 'Nous n\'avons pas trouvé cette commande. Vérifiez le lien que vous avez reçu.',
      erroTipoComprovativo: 'Le justificatif doit être une image (JPG, PNG, WEBP, HEIC) ou un PDF.',
      erroFicheiro: 'Choisissez le fichier du justificatif.', erroGrande: 'Le fichier est trop volumineux (5 Mo maximum).',
      erroJaPago: 'Cette commande n\'est plus en attente de paiement.',
      erroCancelar: 'Cette commande ne peut plus être annulée ici. Contactez le restaurant.',
      erroLer: 'Impossible de lire le fichier.', erroGeral: 'Une erreur s\'est produite.',
      seuPedido: 'Votre commande à emporter', menu: 'Menu', aCarregarPedido: 'Chargement de la commande…', pedidoN: 'Commande n°',
      p1: 'Commande envoyée', p2: 'Acceptée par le restaurant', p3: 'Paiement confirmé', p4: 'Prête à retirer',
      confirmarPagamento: 'Confirmer par le paiement',
      pagueMbway: 'Pour garantir votre commande, payez {valor} par MB WAY au numéro {mbway} et envoyez le justificatif.',
      pagueMbwaySem: 'Pour garantir votre commande, payez {valor} par MB WAY (le restaurant vous indiquera le numéro) et envoyez le justificatif.',
      notaPagamento: 'Indiquez le numéro de commande dans le libellé du paiement.',
      prazo: 'Si nous ne recevons pas le justificatif dans les {min} minutes, l\'heure risque de ne plus être réservée.',
      comprovativo: 'Justificatif de paiement (image ou PDF, 5 Mo maximum)', enviarComprovativo: 'Envoyer le justificatif',
      recusar: 'Cela ne me convient pas, refuser et annuler la commande', temCerteza: 'Vous êtes sûr ? Appuyez de nouveau pour annuler la commande.',
      resumo: 'Récapitulatif', duvidas: 'Des questions ? Contactez le restaurant :', ou: 'ou',
      aguardaTitulo: 'En attente de confirmation du restaurant',
      aguardaTexto: 'Vous avez demandé un retrait le {dia} à {hora}. Vous recevrez un message par {canal} quand le restaurant confirmera l\'heure, avec le lien vers cette page. Vous pouvez aussi garder cette page pour y revenir à tout moment.',
      novaHora: 'Le restaurant propose une nouvelle heure', horaConfirmada: 'Heure confirmée',
      naoFoiPossivel: '{hora} n\'était pas possible. Si cette heure vous convient, confirmez en payant.',
      comprovativoRejeitado: 'Le restaurant n\'a pas pu valider le justificatif précédent. Merci de l\'envoyer à nouveau.',
      comprovativoRecebido: 'Justificatif reçu', aVerificar: 'Le restaurant vérifie le paiement. Vous recevrez bientôt la confirmation finale.',
      confirmada: 'Commande confirmée', emPreparacao: 'En préparation', pagamentoConfirmado: 'Paiement confirmé. Indiquez le numéro de commande à votre arrivée.',
      pronta: 'Votre commande est prête !', podeVir: 'Vous pouvez venir la retirer.', levantada: 'Commande retirée', obrigado: 'Merci et bon appétit !',
      recusada: 'Commande non acceptée', recusadaTexto: 'Nous sommes désolés, mais le restaurant ne peut pas accepter cette commande.',
      cancelada: 'Commande annulée', mensagemRestaurante: 'Message du restaurant : {texto}',
      // Proteção de dados, livro de reclamações e alergénios
      livroReclamacoes: 'Livre de réclamations',
      privacidade: 'Politique de confidentialité',
      notaPrivacidade: 'Nous utilisons vos données uniquement pour traiter cette commande.',
      alergenios: 'Allergènes',
      notaAlergenios: 'Les allergènes de chaque plat sont indiqués sur le menu. Si vous avez une allergie, indiquez-la dans les remarques ou appelez-nous avant de commander.',
      notaAlergeniosSem: 'Vous avez une allergie ? Appelez-nous avant de commander et nous vous dirons quels allergènes contient chaque plat.',
      erroPendentes: 'Vous avez déjà des commandes en attente de confirmation. Attendez la réponse du restaurant ou appelez-le.',
      erroMuitosPedidos: 'Trop de commandes à la suite. Réessayez plus tard ou appelez le restaurant.',
      erroMuitosFicheiros: 'Trop de fichiers à la suite. Réessayez plus tard ou appelez le restaurant.',
      nomesAlergenios: { gluten: 'Gluten', crustaceos: 'Crustacés', ovos: 'Œufs', peixe: 'Poisson', amendoim: 'Arachides', soja: 'Soja', leite: 'Lait', frutos_casca_rija: 'Fruits à coque', aipo: 'Céleri', mostarda: 'Moutarde', sesamo: 'Sésame', sulfitos: 'Sulfites', tremoco: 'Lupin', moluscos: 'Mollusques' },
    },
  };

  // Erros que vêm do servidor (sempre em português) → chave de tradução
  const ERROS = {
    'Indique o seu nome.': 'erroNome', 'Indique um email válido.': 'erroEmail', 'Indique um número de telemóvel válido.': 'erroTelefone',
    'Escolha o dia e a hora de levantamento.': 'erroDiaHora', 'O carrinho está vazio.': 'erroCarrinho',
    'Há um prato no carrinho que já não existe no menu.': 'erroPratoNaoExiste',
    'Essa hora de levantamento já não está disponível. Escolha outra, por favor.': 'erroHoraIndisponivel',
    'Encomenda não encontrada.': 'erroNaoEncontrado',
    'O comprovativo tem de ser uma imagem (JPG, PNG, WEBP, HEIC) ou um PDF.': 'erroTipoComprovativo',
    'Escolha o ficheiro do comprovativo.': 'erroFicheiro', 'O ficheiro é demasiado grande (máximo 5 MB).': 'erroGrande',
    'Esta encomenda já não está à espera de pagamento.': 'erroJaPago',
    'Esta encomenda já não pode ser cancelada aqui. Contacte o restaurante.': 'erroCancelar',
    'Não foi possível enviar a encomenda. Tente novamente.': 'erroEnviar',
    'Já tem pedidos à espera de confirmação. Aguarde a resposta do restaurante ou contacte-o por telefone.': 'erroPendentes',
    'Fez demasiados pedidos seguidos. Tente de novo mais tarde ou contacte o restaurante por telefone.': 'erroMuitosPedidos',
    'Enviou demasiados ficheiros seguidos. Tente de novo mais tarde ou contacte o restaurante por telefone.': 'erroMuitosFicheiros',
  };

  const BANDEIRAS = {
    pt: '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="12" height="20" fill="#046a38"/><rect x="12" width="18" height="20" fill="#da291c"/><circle cx="12" cy="10" r="4.2" fill="#ffe900" stroke="#da291c" stroke-width=".6"/><path d="M10 8h4v3.2a2 2 0 0 1-4 0z" fill="#fff" stroke="#da291c" stroke-width=".7"/></svg>',
    en: '<svg viewBox="0 0 60 30" aria-hidden="true"><clipPath id="bandeira-gb"><path d="M0 0v30h60V0z"/></clipPath><g clip-path="url(#bandeira-gb)"><path d="M0 0v30h60V0z" fill="#012169"/><path d="M0 0l60 30m0-30L0 30" stroke="#fff" stroke-width="6"/><path d="M0 0l60 30m0-30L0 30" stroke="#c8102e" stroke-width="2.4"/><path d="M30 0v30M0 15h60" stroke="#fff" stroke-width="10"/><path d="M30 0v30M0 15h60" stroke="#c8102e" stroke-width="6"/></g></svg>',
    es: '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#aa151b"/><rect y="5" width="30" height="10" fill="#f1bf00"/></svg>',
    fr: '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="10" height="20" fill="#002395"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ed2939"/></svg>',
  };

  function detetar() {
    try { const g = localStorage.getItem(CHAVE); if (IDIOMAS.includes(g)) return g; } catch { /* sem armazenamento */ }
    for (const l of navigator.languages || [navigator.language || '']) {
      const c = String(l).slice(0, 2).toLowerCase();
      if (IDIOMAS.includes(c)) return c;
    }
    return 'pt';
  }

  let idioma = detetar();
  let traducoesMenu = null;

  function t(chave, vars) {
    const v = (T[idioma] && T[idioma][chave] != null) ? T[idioma][chave] : T.pt[chave];
    if (typeof v !== 'string') return v == null ? chave : v;
    return vars ? v.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : v;
  }

  function aplicar(raiz = document) {
    document.documentElement.lang = LOCALE[idioma];
    raiz.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = t(n.dataset.i18n); });
    raiz.querySelectorAll('[data-i18n-placeholder]').forEach((n) => { n.placeholder = t(n.dataset.i18nPlaceholder); });
    raiz.querySelectorAll('[data-i18n-aria]').forEach((n) => { n.setAttribute('aria-label', t(n.dataset.i18nAria)); });
    raiz.querySelectorAll('[data-idiomas]').forEach(desenharBandeiras);
  }

  function desenharBandeiras(caixa) {
    if (!caixa.childElementCount) {
      for (const l of IDIOMAS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'bandeira';
        b.dataset.idioma = l;
        b.title = NOMES[l];
        b.setAttribute('aria-label', NOMES[l]);
        b.innerHTML = BANDEIRAS[l];
        b.addEventListener('click', () => definir(l));
        caixa.append(b);
      }
    }
    caixa.querySelectorAll('.bandeira').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.idioma === idioma)));
  }

  function definir(l) {
    if (!IDIOMAS.includes(l) || l === idioma) return;
    idioma = l;
    try { localStorage.setItem(CHAVE, l); } catch { /* */ }
    aplicar();
    document.dispatchEvent(new CustomEvent('idioma', { detail: l }));
  }

  // Traduções do menu (vêm em api/menu, campo "traducoes")
  const traduzirMenu = (m) => { if (m && m.traducoes) traducoesMenu = m.traducoes; };
  const daMenu = (grupo, chave, campo) => {
    if (idioma === 'pt' || !traducoesMenu) return null;
    const x = traducoesMenu[grupo] && traducoesMenu[grupo][chave];
    if (!x) return null;
    const y = x[idioma];
    return (campo ? y && y[campo] : y) || null;
  };
  const prato = (p) => ({ nome: daMenu('pratos', p.id, 'nome') || p.nome, descricao: daMenu('pratos', p.id, 'descricao') || p.descricao || '' });
  const categoria = (c) => daMenu('categorias', c.id) || c.nome;
  const opcao = (v) => (v ? daMenu('opcoes', v) || v : v);
  const erro = (msg) => (ERROS[msg] ? t(ERROS[msg]) : msg);
  const euro = () => new Intl.NumberFormat(LOCALE[idioma], { style: 'currency', currency: 'EUR' });

  window.I18N = { t, aplicar, definir, idioma: () => idioma, locale: () => LOCALE[idioma], traduzirMenu, prato, categoria, opcao, erro, euro };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => aplicar());
  else aplicar();
})();
