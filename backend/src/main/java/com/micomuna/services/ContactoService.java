package com.micomuna.services;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import com.micomuna.client.MailService;
import com.micomuna.dtos.ContactoRequest;
import com.micomuna.exceptions.ContactoNoEnviadoException;

// Formulario de contacto del inicio: arma un correo de texto plano para la casilla de soporte. No guarda nada.
@Service
public class ContactoService {

	private static final Logger log = LoggerFactory.getLogger(ContactoService.class);

	private final MailService mail;
	private final String destino;
	private final LimitadorPorDireccion limitador;

	@Autowired
	public ContactoService(MailService mail, @Value("${micomuna.contacto.destino}") String destino) {
		this(mail, destino, new LimitadorPorDireccion(System::nanoTime));
	}

	ContactoService(MailService mail, String destino, LimitadorPorDireccion limitador) {
		this.mail = mail;
		this.destino = destino;
		this.limitador = limitador;
	}

	// "direccion" es la IP remota de la conexión (nunca un encabezado que mande el cliente).
	public void enviar(ContactoRequest pedido, String direccion) {
		// Campo trampa: un bot lo completa y una persona no lo ve. Se responde como si todo hubiera salido bien,
		// sin enviar nada y sin gastar el cupo de la IP.
		if (pedido.sitioWeb() != null && !pedido.sitioWeb().isBlank()) {
			log.info("Mensaje de contacto descartado por el campo trampa");
			return;
		}
		limitador.registrar(direccion);

		// Un salto de línea en el nombre o el correo permitiría colar cabeceras en el correo.
		String nombre = enUnaLinea(pedido.nombre());
		String correo = enUnaLinea(pedido.correo());
		String asunto = "[MiComuna] " + pedido.motivo().getNombre() + " de " + nombre;
		String texto = "Nombre: " + nombre + "\n"
				+ "Correo: " + correo + "\n"
				+ "Motivo: " + pedido.motivo().getNombre() + "\n\n"
				+ pedido.mensaje() + "\n";
		try {
			mail.enviar(destino, asunto, texto, correo);
		} catch (RuntimeException e) {
			// Sin los datos de la persona en el registro.
			log.warn("No se pudo enviar el mensaje de contacto ({})", e.getClass().getSimpleName());
			throw new ContactoNoEnviadoException("No pudimos enviar tu mensaje. Probá de nuevo en unos minutos.");
		}
	}

	// Cambia saltos de línea y otros caracteres de control por un espacio.
	static String enUnaLinea(String texto) {
		return texto.replaceAll("[\\p{Cntrl}\\u0085\\u2028\\u2029]+", " ").trim();
	}
}
