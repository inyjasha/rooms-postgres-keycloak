param([ValidateSet("pg","auth")]$Lab="pg")
docker compose -p "rooms-$Lab" -f "$PSScriptRoot/compose.yaml" -f "$PSScriptRoot/$Lab.yaml" @args
exit $LASTEXITCODE
