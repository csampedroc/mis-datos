---
id: rectificacion
subject: 'Solicitud de rectificación y actualización de mis datos personales'
default_request: 'Solicito que corrijan o actualicen los siguientes datos personales míos: [indica el dato incorrecto y el valor correcto].'
status: draft
reviewed_by: null
reviewed_at: null
---

{{#city}}{{city}}, {{/city}}{{date}}

Señores
{{company_name}}
Presente.

Yo, {{full_name}}, con cédula o pasaporte n.º {{id_number}}, en ejercicio del derecho de rectificación y actualización reconocido en el artículo 14 de la Ley Orgánica de Protección de Datos Personales (LOPDP), presento la siguiente solicitud:

{{request}}
{{#data_description}}

Datos a los que se refiere la solicitud: {{data_description}}
{{/data_description}}

Recibiré notificaciones en: {{notification_address}}

Adjunto copia de mi documento de identidad.

Atentamente,

{{signature}}
{{full_name}}
{{id_number}}
