package com.virgendechapi.yapes

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LectorYapeTest {
    @Test fun teEnvioUnPago() {
        assertEquals(YapeLeido("Rosa Vilca M.", 50.0), LectorYape.leer("Confirmación de Pago", "Yape! Rosa Vilca M. te envió un pago por S/ 50"))
    }
    @Test fun conDecimalesYMiles() {
        assertEquals(YapeLeido("Juan Perez", 1250.5), LectorYape.leer(null, "Juan Perez te envió un pago por S/ 1,250.50"))
    }
    @Test fun teYapeo() {
        assertEquals(YapeLeido("Ana María Quispe", 12.0), LectorYape.leer("Yape", "Ana María Quispe te yapeó S/12.00"))
    }
    @Test fun recibisteDe() {
        assertEquals(YapeLeido("Pedro Ramos", 30.0), LectorYape.leer("Yape", "Recibiste S/ 30.00 de Pedro Ramos"))
    }
    @Test fun salidaNoCuenta() {
        assertNull(LectorYape.leer("Yape", "Yapeaste S/ 20.00 a Juan Perez"))
    }
    @Test fun promocionNoCuenta() {
        assertNull(LectorYape.leer("Yape", "Gana S/ 10 invitando a tus amigos"))
    }
    @Test fun comaDecimal() {
        assertEquals(50.5, LectorYape.numero("50,5")!!, 0.001)
    }
}
