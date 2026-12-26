; Quando já existe uma versão mais antiga, o instalador do Windows apenas a substitui na mesma
; pasta, sem perguntar se deve desinstalar antes. Reinstalar a mesma versão ou voltar para uma
; anterior continua mostrando as opções.

!define MUI_CUSTOMFUNCTION_GUIINIT ReplaceOlderVersion

; Este ponto do modelo do Tauri vem depois das variáveis e antes de a interface ser montada.
!macro NSIS_HOOK_PREFINISHPAGE
  Var ReplacingOlderVersion

  Function ReplaceOlderVersion
    ${If} $PassiveMode = 1
      Return
    ${EndIf}
    ReadRegStr $ExistingVersion SHCTX "${UNINSTKEY}" "DisplayVersion"
    ${If} $ExistingVersion == ""
      Return
    ${EndIf}
    nsis_tauri_utils::SemverCompare "${VERSION}" $ExistingVersion
    Pop $VersionCompareResult
    ${If} $VersionCompareResult = 1
      StrCpy $ReplacingOlderVersion 1
      StrCpy $UpdateMode 1  ; não desinstala a versão anterior
      StrCpy $PassiveMode 1 ; pula as páginas até a instalação
    ${EndIf}
  FunctionEnd
!macroend

; Daqui em diante volta ao modo normal: pergunta antes de fechar o MDReader, se estiver aberto,
; e mostra a página final.
!macro NSIS_HOOK_PREINSTALL
  ${If} $ReplacingOlderVersion = 1
    StrCpy $PassiveMode 0
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} $ReplacingOlderVersion = 1
    StrCpy $UpdateMode 0 ; senão a opção de atalho da página final seria ignorada
    SetAutoClose true
  ${EndIf}
!macroend
