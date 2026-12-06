package com.micomuna.client;

// Envío de correo detrás de una interfaz propia: en desarrollo va a Mailpit y en producción a un SMTP real.
// Lanza una excepción de runtime si no pudo enviar; quien llama decide qué hacer.
public interface MailService {

	void enviar(String destino, String asunto, String texto);

	// Igual que el anterior, pero con una dirección de respuesta (Reply-To). Quien implementa el correo real lo sobrescribe;
	// si no, se manda sin dirección de respuesta.
	default void enviar(String destino, String asunto, String texto, String responderA) {
		enviar(destino, asunto, texto);
	}
}
