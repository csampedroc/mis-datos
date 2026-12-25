---
id: oposicion
subject: 'Solicitud de oposición al tratamiento de mis datos personales'
default_request: 'Me opongo a que usen mis datos personales, incluido su uso para publicidad directa, y solicito que dejen de contactarme con fines comerciales.'
access_subject: 'Solicitud de oposición al tratamiento de mis datos personales y de acceso a ellos'
access_option: 'También pedir qué datos tienen, de dónde los sacaron y a quién se los pasaron'
status: draft
reviewed_by: null
reviewed_at: null
---

{{#city}}{{city}}, {{/city}}{{date}}

Señores
{{company_name}}
Presente.

Yo, {{full_name}}, con cédula o pasaporte n.º {{id_number}}, en ejercicio del derecho de oposición reconocido en el artículo 16 de la Ley Orgánica de Protección de Datos Personales (LOPDP), presento la siguiente solicitud:

{{request}}
{{#access}}

Además, en ejercicio del derecho de acceso reconocido en el artículo 13 de la LOPDP, solicito acceso a todos mis datos personales y a la información del artículo 12, en especial de dónde obtuvieron mis datos y a quién los han comunicado.
{{/access}}
{{#data_description}}

Datos a los que se refiere la solicitud: {{data_description}}
{{/data_description}}

Recibiré notificaciones en: {{notification_address}}

Adjunto copia de mi documento de identidad.

Atentamente,

{{signature}}
{{full_name}}
{{id_number}}
