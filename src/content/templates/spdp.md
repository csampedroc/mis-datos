---
id: spdp
subject: 'Reclamo por falta de atención a mi solicitud de protección de datos personales'
default_request: 'Solicito que la Superintendencia de Protección de Datos Personales conozca mi reclamo y disponga que la empresa atienda mi solicitud.'
status: draft
reviewed_by: null
reviewed_at: null
---

<!-- Elements of Res. SPDP-SPDP-2024-0013-R, art. 16. TODO-LEGAL: the Anexo 2 form also asks for the company's legal representative; confirm whether reforms SPDP-SPD-2026-0003-R and SPDP-SPD-2026-0038-R change the annexes. -->

{{city}}, {{date}}

Señores
Superintendencia de Protección de Datos Personales
Presente.

Yo, {{full_name}}, presento este reclamo contra {{company_name}}.

Datos de quien presenta el reclamo

Nombres y apellidos: {{full_name}}
Cédula o pasaporte: {{id_number}}
Correo electrónico: {{applicant_email}}
Teléfono: {{applicant_phone}}
Domicilio legal: {{applicant_address}}

Responsable del tratamiento de datos

Razón social o nombres: {{company_name}}
{{#company_trade_name}}Nombre comercial: {{company_trade_name}}
{{/company_trade_name}}RUC o número de identificación: {{company_id}}
Correo electrónico: {{company_email}}
Teléfono: {{company_phone}}
Domicilio legal: {{company_address}}

Fundamentos de hecho

El {{request_date}} envié a {{company_name}} una solicitud para ejercer mi derecho {{right_name}}. {{issue}}
{{#data_description}}

Datos a los que se refiere el reclamo: {{data_description}}
{{/data_description}}

Fundamentos de derecho

Presento este reclamo al amparo del artículo 64 de la Ley Orgánica de Protección de Datos Personales (LOPDP), del artículo 16 de su Reglamento General y de la Resolución SPDP-SPDP-2024-0013-R. El derecho {{right_name}} está reconocido en el {{right_article}} de la LOPDP.

Medios de prueba

Adjunto:

- Copia legible de mi documento de identidad.
- Copia de la solicitud que envié a la empresa y prueba de su envío o recepción.{{#company_response}}
- Copia de la respuesta de la empresa.{{/company_response}}

Petición

{{request}}

Notificaciones

Recibiré notificaciones en: {{notification_address}}

Atentamente,

{{signature}}
{{full_name}}
{{id_number}}
